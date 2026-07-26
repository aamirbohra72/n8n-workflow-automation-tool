import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../env.js";

const encoder = new TextEncoder();

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
};

export type JwtPayload = {
  sub: string;
  email: string;
};

function secretKey() {
  return encoder.encode(env.jwtSecret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function signToken(user: AuthUser): Promise<string> {
  return new SignJWT({ email: user.email } satisfies Omit<JwtPayload, "sub">)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(env.jwtExpiresIn)
    .sign(secretKey());
}

export async function verifyToken(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(token, secretKey());
  const sub = payload.sub;
  const email = payload.email;
  if (typeof sub !== "string" || typeof email !== "string") {
    throw new Error("Invalid token payload");
  }
  return { sub, email };
}

export function toPublicUser(user: {
  id: string;
  email: string;
  name: string | null;
}): AuthUser {
  return { id: user.id, email: user.email, name: user.name };
}
