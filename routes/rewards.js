const express = require('express');
const db = require('../data/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/rewards/balance
router.get('/balance', requireAuth, (req, res) => {
  const user = db.getById('users', req.user.id);
  const history = db.filter('reward_transactions', t => t.user_id === req.user.id);
  history.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return res.json({
    success: true,
    reward_points: user ? user.reward_points || 0 : 0,
    history
  });
});

// GET /api/rewards/store (Public / Authenticated)
router.get('/store', (req, res) => {
  const products = db.filter('products', p => p.active !== false);
  return res.json({ success: true, products });
});

// POST /api/rewards/redeem
router.post('/redeem', requireAuth, (req, res) => {
  try {
    const { product_id, shipping_address } = req.body;
    if (!product_id) {
      return res.status(400).json({ success: false, message: 'Please select a product to redeem.' });
    }

    const product = db.getById('products', product_id);
    if (!product || product.active === false) {
      return res.status(404).json({ success: false, message: 'Selected product is unavailable or not found.' });
    }

    if (product.stock <= 0) {
      return res.status(400).json({ success: false, message: 'Sorry, this product is currently out of stock.' });
    }

    const user = db.getById('users', req.user.id);
    const userPoints = user.reward_points || 0;

    if (userPoints < product.points) {
      return res.status(400).json({
        success: false,
        message: `Insufficient Reward Points! You have ${userPoints} points, but this product requires ${product.points} points.`
      });
    }

    // Deduct points
    const newPoints = userPoints - product.points;
    db.update('users', user.id, { reward_points: newPoints });

    // Decrement stock
    db.update('products', product.id, { stock: product.stock - 1 });

    // Generate redemption request
    const redemptionId = 'RDM-' + Date.now().toString().slice(-6);
    const newRedemption = {
      id: redemptionId,
      user_id: user.id,
      user_name: user.full_name,
      user_mobile: user.mobile,
      product_id: product.id,
      product_name: product.name,
      category: product.category,
      points_spent: product.points,
      delivery_address: shipping_address ? shipping_address.trim() : `${user.address}, ${user.city} - ${user.pincode}`,
      status: 'Pending', // Pending -> Approved -> Dispatched -> Delivered
      tracking_note: 'Redemption request logged. Processing dispatch with eco-delivery partner.',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    db.insert('redemptions', newRedemption);

    // Record Reward Transaction debit
    db.insert('reward_transactions', {
      user_id: user.id,
      request_id: null,
      points: -product.points,
      type: 'debit',
      description: `Redeemed product: ${product.name} (Order ID: ${redemptionId})`
    });

    // Notify user
    db.addNotification(
      user.id,
      'Product Redemption Confirmed',
      `You redeemed ${product.name} for ${product.points} points. Order ${redemptionId} is being processed for delivery.`,
      'redemption',
      redemptionId
    );

    // Audit log
    db.audit(
      user.id,
      user.full_name,
      'PRODUCT_REDEEMED',
      `Redeemed ${product.name} (${product.points} pts). Remaining balance: ${newPoints} pts`
    );

    return res.status(201).json({
      success: true,
      message: `Redemption successful! ${product.points} points deducted. Your eco-friendly product will be dispatched soon.`,
      redemption: newRedemption,
      remaining_points: newPoints
    });
  } catch (err) {
    console.error('Redeem error:', err);
    return res.status(500).json({ success: false, message: 'Server error during reward redemption.' });
  }
});

// GET /api/rewards/my-redemptions
router.get('/my-redemptions', requireAuth, (req, res) => {
  const redemptions = db.filter('redemptions', r => r.user_id === req.user.id);
  redemptions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, redemptions });
});

// ADMIN: GET /api/rewards/admin/redemptions
router.get('/admin/redemptions', requireAuth, requireRole('admin'), (req, res) => {
  const redemptions = db.getAll('redemptions');
  redemptions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, redemptions });
});

// ADMIN: PUT /api/rewards/admin/redemptions/:id
router.put('/admin/redemptions/:id', requireAuth, requireRole('admin'), (req, res) => {
  const { status, tracking_note } = req.body;
  const redemption = db.getById('redemptions', req.params.id);
  if (!redemption) return res.status(404).json({ success: false, message: 'Redemption order not found.' });

  const updated = db.update('redemptions', redemption.id, {
    status: status || redemption.status,
    tracking_note: tracking_note || redemption.tracking_note
  });

  db.addNotification(
    redemption.user_id,
    'Redemption Order Update',
    `Your order for ${redemption.product_name} (${redemption.id}) status is now: ${updated.status}. Note: ${updated.tracking_note}`,
    'redemption',
    redemption.id
  );

  db.audit(req.user.id, req.user.full_name, 'REDEMPTION_UPDATED', `Updated order ${redemption.id} to ${updated.status}`);

  return res.json({ success: true, message: 'Redemption status updated.', redemption: updated });
});

// ADMIN: POST /api/rewards/admin/products (Create/update product)
router.post('/admin/products', requireAuth, requireRole('admin'), (req, res) => {
  const { id, name, category, description, points, stock, image_icon, active } = req.body;
  if (!name || !points) {
    return res.status(400).json({ success: false, message: 'Product name and required points are mandatory.' });
  }

  if (id) {
    const existing = db.getById('products', id);
    if (!existing) return res.status(404).json({ success: false, message: 'Product not found.' });

    const updated = db.update('products', id, {
      name: name.trim(),
      category: category ? category.trim() : existing.category,
      description: description ? description.trim() : existing.description,
      points: parseInt(points, 10),
      stock: parseInt(stock !== undefined ? stock : existing.stock, 10),
      image_icon: image_icon || existing.image_icon,
      active: active !== undefined ? !!active : existing.active
    });

    db.audit(req.user.id, req.user.full_name, 'PRODUCT_UPDATED', `Updated product ${name}`);
    return res.json({ success: true, message: 'Product updated.', product: updated });
  } else {
    const newProduct = {
      name: name.trim(),
      category: (category || 'General').trim(),
      description: (description || '').trim(),
      points: parseInt(points, 10),
      stock: parseInt(stock || 0, 10),
      image_icon: image_icon || 'box',
      active: active !== undefined ? !!active : true
    };

    const created = db.insert('products', newProduct);
    db.audit(req.user.id, req.user.full_name, 'PRODUCT_CREATED', `Created store product ${name}`);
    return res.status(201).json({ success: true, message: 'Product added to catalogue.', product: created });
  }
});

module.exports = router;
