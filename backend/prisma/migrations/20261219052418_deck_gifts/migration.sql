-- CreateTable
CREATE TABLE "deck_gifts" (
    "user_id" UUID NOT NULL,
    "gift_id" VARCHAR(40) NOT NULL,
    "granted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deck_gifts_pkey" PRIMARY KEY ("user_id","gift_id")
);

-- AddForeignKey
ALTER TABLE "deck_gifts" ADD CONSTRAINT "deck_gifts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
