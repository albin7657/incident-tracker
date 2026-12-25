import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = process.env.PORT || 5000;

try {
  // Without CLIENT_URL, cors() falls back to allowing every origin
  if (!process.env.CLIENT_URL) throw new Error("CLIENT_URL is missing in .env");
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing in .env");
  // A short HS256 secret can be brute-forced offline from any issued token
  if (Buffer.byteLength(process.env.JWT_SECRET, "utf8") < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes");
  }
  await connectDB(process.env.MONGO_URI);
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
} catch (err) {
  console.error("Failed to start:", err.message);
  process.exit(1);
}