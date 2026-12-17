import { PrismaClient } from "@prisma/client";
import process from "node:process";

const [cartId] = process.argv.slice(2);
if (!cartId) throw new Error("Pass the shared cart id to inspect");

const prisma = new PrismaClient();
try {
  const [paymentAuditCount, orderCount] = await Promise.all([
    prisma.auditLog.count({ where: { entityType: "SharedCart", entityId: cartId, action: "MOCK_PAYMENT_SUCCEEDED" } }),
    prisma.order.count({ where: { cartId } }),
  ]);
  process.stdout.write(JSON.stringify({ paymentAuditCount, orderCount }));
} finally {
  await prisma.$disconnect();
}
