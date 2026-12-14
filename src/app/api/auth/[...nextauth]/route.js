import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";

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
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        try {
          const apiUrl = process.env.ORFEOAPI;
          const res = await fetch(`${apiUrl}/users/login`, { 
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: credentials.username,
              password: credentials.password,
            }),
          });

          const user = await res.json();

          if (res.ok && user) {
            return {
              id: user.id.toString(),
              name: user.name,
              email: user.email,
              autor: user.autor ? user.autor.id : null 
            };
          }
          return null;
        } catch (error) {
          console.error("Error al conectar con el backend:", error);
          return null;
        }
      }
    })
  ],
  callbacks: {
    // 1. Se ejecuta al iniciar sesión (ideal para registrar/buscar usuarios de Google en tu API)
    async signIn({ user, account }) {
      if (account.provider === "google") {
         console.log("Usuario de Google recibido:", user);
        try {
          const apiUrl = process.env.ORFEOAPI;
          // Llama a un endpoint en tu backend que busque por email o cree el usuario si no existe
          const res = await fetch(`${apiUrl}/users/google-login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: user.email,
              name: user.name,
              image: user.image,
            }),
          });

          const dbUser = await res.json();

          if (res.ok && dbUser) {
            // Sobrescribimos los datos de Google con los de tu base de datos
            user.id = dbUser.id.toString();
            user.autor = dbUser.autor ? dbUser.autor.id : null;
            return true;
          }
          return false; // Bloquea el acceso si tu API falla
        } catch (error) {
          console.error("Error sincronizando usuario de Google:", error);
          return false;
        }
      }
      return true;
    },

    // 2. Guarda los datos (ya sean de Credentials o de Google) en el JWT
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.autor = user.autor ?? null; 
      }
      return token;
    },

    // 3. Pasa los datos del token a la sesión del cliente
    async session({ session, token }) {
      if (token) {
        session.user = {
          ...session.user,
          id: token.id,
          name: token.name,
          email: token.email,
          autor: token.autor, 
        };
      }
      return session;
    }
  },
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
