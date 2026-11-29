CREATE TABLE "dashboard_state" (
	"id" integer PRIMARY KEY,
	"snapshot" jsonb NOT NULL,
	"signing_key" text NOT NULL
);
