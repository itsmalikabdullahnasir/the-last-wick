CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"runs" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"forest" integer DEFAULT 0 NOT NULL,
	"library" integer DEFAULT 0 NOT NULL,
	"mountain" integer DEFAULT 0 NOT NULL,
	"memories" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "run_players" (
	"run_id" uuid NOT NULL,
	"slot" smallint NOT NULL,
	"guest" uuid NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "run_players_run_id_slot_pk" PRIMARY KEY("run_id","slot")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"region" text NOT NULL,
	"seed" integer NOT NULL,
	"won" smallint NOT NULL,
	"seconds" integer NOT NULL,
	"memories" smallint NOT NULL,
	"solved" smallint NOT NULL,
	"score" integer NOT NULL,
	"team" smallint NOT NULL,
	"ended_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "run_players" ADD CONSTRAINT "run_players_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_players" ADD CONSTRAINT "run_players_guest_profiles_id_fk" FOREIGN KEY ("guest") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "run_players_guest" ON "run_players" USING btree ("guest");--> statement-breakpoint
CREATE INDEX "runs_board" ON "runs" USING btree ("region","score" DESC NULLS LAST);