import NextAuth, { type DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { z } from "zod";
import { connectDB } from "@/server/db";
import { upsertUser } from "@/server/services/users";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

export const devLoginEnabled = process.env.ENABLE_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";
export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

const providers: Provider[] = [];
if (googleEnabled) providers.push(Google({ authorization: { params: { prompt: "select_account" } } }));
if (devLoginEnabled) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Developer login",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(raw) {
        const parsed = z.object({ email: z.email() }).safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        return { id: email, email, name: email.split("@")[0] };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  trustHost: true,
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "google") {
        // Only accept verified Google emails.
        return Boolean(profile?.email && profile.email_verified !== false);
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user?.email) {
        await connectDB();
        const dbUser = await upsertUser({
          email: user.email,
          name: user.name ?? "",
          image: user.image ?? null,
          provider: account?.provider ?? "google",
        });
        token.uid = dbUser._id.toString();
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid && session.user) session.user.id = token.uid as string;
      return session;
    },
  },
});
