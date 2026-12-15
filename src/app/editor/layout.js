import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
// Ajusta esta ruta al lugar exacto donde exportes `authOptions`
// (por ejemplo '@/app/api/auth/[...nextauth]/route' o '@/lib/auth')
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

export const dynamic = 'force-dynamic';

export default async function EditorLayout({ children }) {
  const session = await getServerSession(authOptions);

  // Si no hay sesión o no hay usuario autenticado, paramos aquí
  if (!session || !session.user) {
    redirect('/api/auth/signin?callbackUrl=/editor');
  }

  // Sesión válida: avanzamos y renderizamos la ruta hija
  return (
    <div className="min-h-screen">
      {children}
    </div>
  );
}