CREATE TYPE "public"."appeal_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TABLE "appeals" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "appeals_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"submission_id" integer NOT NULL,
	"constraint_id" integer NOT NULL,
	"reason" text NOT NULL,
	"status" "appeal_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"response" text,
	"decided_by" integer,
	"decided_at" timestamp with time zone,
	"score_before" integer,
	"score_after" integer,
	CONSTRAINT "appeals_submissionId_constraintId_unique" UNIQUE("submission_id","constraint_id"),
	CONSTRAINT "decided_iff_not_pending" CHECK (num_nonnulls("appeals"."response", "appeals"."decided_by", "appeals"."decided_at") = CASE WHEN "appeals"."status" = 'pending' THEN 0 ELSE 3 END),
	CONSTRAINT "scores_iff_accepted" CHECK (num_nonnulls("appeals"."score_before", "appeals"."score_after") = CASE WHEN "appeals"."status" = 'accepted' THEN 2 ELSE 0 END)
);
--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_constraint_id_lab_constraints_id_fk" FOREIGN KEY ("constraint_id") REFERENCES "public"."lab_constraints"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;