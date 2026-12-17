import { PrismaClient } from "@prisma/client";
import process from "node:process";

const [cartId] = process.argv.slice(2);
if (!cartId) throw new Error("Pass the shared cart id to close for the browser test");

const prisma = new PrismaClient();
try {
  await prisma.sharedCart.update({ where: { id: cartId }, data: { closesAt: new Date(Date.now() - 1_000) } });
} finally {
  await prisma.$disconnect();
}
