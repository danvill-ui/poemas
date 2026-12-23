import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";

function getBackendUrl() {
  return (
    process.env.ORFEOAPI ||
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    ""
  ).replace(/\/+$/, "");
}

function normalizeRol(rol) {
  const limpio = String(rol || "").trim().toLowerCase();
  return limpio === "admin" ? "admin" : "usuario";
}

function normalizeAutorClaim(autor) {
  if (autor === undefined) return undefined;
  if (autor === null) return null;

  if (typeof autor === "string" || typeof autor === "number") {
    const trimmed = String(autor).trim();
    return trimmed ? trimmed : null;
  }

  if (typeof autor === "object") {
    const rawId = autor.id ?? autor.autor_id ?? autor.id_autor ?? null;
    const id =
      rawId !== null && rawId !== undefined && String(rawId).trim() !== ""
        ? String(rawId)
        : null;

    return {
      ...autor,
      ...(id ? { id } : {}),
    };
  }

  return null;
}

export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        username: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        const apiUrl = getBackendUrl();
        if (!apiUrl) {
          console.error("Falta ORFEOAPI en las variables de entorno del servidor");
          return null;
        }

        try {
          const res = await fetch(`${apiUrl}/users/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: credentials.username.trim().toLowerCase(),
              password: credentials.password,
            }),
          });

          const data = await res.json().catch(() => null);
          const dbUser = data?.user ?? data;

          if (!res.ok || !dbUser?.id) {
            console.error("Login rechazado por ORFEOAPI:", res.status, data);
            return null;
          }

          return {
            id: String(dbUser.id),
            name: dbUser.name ?? dbUser.nombre ?? "",
            email: dbUser.email,
            rol: normalizeRol(dbUser.rol),
            autor:
              typeof dbUser.autor === "object"
                ? (dbUser.autor?.id ?? null)
                : (dbUser.autor ?? null),
          };
        } catch (error) {
          console.error("Error al conectar con el backend:", error);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        const apiUrl = getBackendUrl();
        if (!apiUrl) {
          console.error("Falta ORFEOAPI en signIn de Google");
          return false;
        }

        try {
          const res = await fetch(`${apiUrl}/users/google-login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: user.email,
              name: user.name,
              image: user.image,
            }),
          });

          const dbUser = await res.json().catch(() => null);

          if (res.ok && dbUser?.id) {
            user.id = String(dbUser.id);
            user.rol = normalizeRol(dbUser.rol);
            user.autor =
              dbUser.autor && typeof dbUser.autor === "object"
                ? dbUser.autor
                : (dbUser.autor ?? null);
            return true;
          }

          console.error("Google login rechazado por ORFEOAPI:", res.status, dbUser);
          return false;
        } catch (error) {
          console.error("Error sincronizando usuario de Google:", error);
          return false;
        }
      }
      return true;
    },

    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.rol = normalizeRol(user.rol);
        token.autor = normalizeAutorClaim(user.autor) ?? null;
      } else if (!token.rol) {
        token.rol = "usuario";
      }

      if (trigger === "update" && session) {
        if (typeof session.name === "string") {
          token.name = session.name;
        }

        const incomingRol = session.rol ?? session.user?.rol;
        if (typeof incomingRol === "string" && incomingRol.trim()) {
          token.rol = normalizeRol(incomingRol);
        }

        const incomingAutor =
          session.autor !== undefined ? session.autor : session.user?.autor;

        if (incomingAutor !== undefined) {
          const normalized = normalizeAutorClaim(incomingAutor);

          if (
            normalized === null &&
            token.autor &&
            typeof token.autor === "object" &&
            session.clearAutor !== true
          ) {
            return token;
          }

          token.autor = normalized;
        }
      }

      return token;
    },

    async session({ session, token }) {
      if (token) {
        session.user = {
          ...session.user,
          id: token.id,
          name: token.name,
          email: token.email,
          rol: normalizeRol(token.rol),
          autor: normalizeAutorClaim(token.autor) ?? null,
        };
      }
      return session;
    },
  },
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
};