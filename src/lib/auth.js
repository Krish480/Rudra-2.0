import jwt from "jsonwebtoken";
import config from "@/lib/config";

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
    return null;
  }
}