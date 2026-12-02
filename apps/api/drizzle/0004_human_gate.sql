CREATE TABLE "verdict_decisions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "verdict_decisions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"verdict_id" integer NOT NULL,
	"ta_id" integer NOT NULL,
	"before" "verdict_value" NOT NULL,
	"after" "verdict_value" NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decision_is_pass_or_violation" CHECK ("verdict_decisions"."after" IN ('pass', 'violation'))
);
--> statement-breakpoint
ALTER TABLE "labs" ADD COLUMN "sample_seed" text DEFAULT md5(gen_random_uuid()::text || gen_random_uuid()::text) NOT NULL;--> statement-breakpoint
ALTER TABLE "labs" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "labs" ADD COLUMN "published_by" integer;--> statement-breakpoint
ALTER TABLE "verdict_decisions" ADD CONSTRAINT "verdict_decisions_verdict_id_verdicts_id_fk" FOREIGN KEY ("verdict_id") REFERENCES "public"."verdicts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verdict_decisions" ADD CONSTRAINT "verdict_decisions_ta_id_users_id_fk" FOREIGN KEY ("ta_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verdict_decisions_verdict_id_index" ON "verdict_decisions" USING btree ("verdict_id");--> statement-breakpoint
ALTER TABLE "labs" ADD CONSTRAINT "labs_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;