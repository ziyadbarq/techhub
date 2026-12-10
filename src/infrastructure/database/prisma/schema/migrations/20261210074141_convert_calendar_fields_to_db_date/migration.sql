-- AlterTable
ALTER TABLE "asset_disposals" ALTER COLUMN "disposalDate" SET DATA TYPE DATE;

-- AlterTable
ALTER TABLE "assets" ALTER COLUMN "purchaseDate" SET DATA TYPE DATE;

-- AlterTable
ALTER TABLE "contracts" ALTER COLUMN "startDate" SET DATA TYPE DATE,
ALTER COLUMN "endDate" SET DATA TYPE DATE;

-- AlterTable
ALTER TABLE "persons" ALTER COLUMN "hireDate" SET DATA TYPE DATE,
ALTER COLUMN "terminationDate" SET DATA TYPE DATE;

-- AlterTable
ALTER TABLE "warranties" ALTER COLUMN "startDate" SET DATA TYPE DATE,
ALTER COLUMN "endDate" SET DATA TYPE DATE;
