-- CreateTable
CREATE TABLE "profiles" (
    "user_id" UUID NOT NULL,
    "dice_skin" VARCHAR(24) NOT NULL,
    "card_back" VARCHAR(24) NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
