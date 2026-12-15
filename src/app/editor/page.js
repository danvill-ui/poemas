import React from 'react';
import { redirect } from 'next/navigation';
import PoemLexicalEditor from '@/components/PoemLexicalEditor';

/**
 * Sustituye esto por tu lectura real de sesión en Next.js
 * (por ejemplo auth(), getServerSession() o cookies).
 */
async function getCurrentSessionUser() {
  return {
    id: 'user_demo_1',
    name: 'Poeta Invitado',
    email: 'poeta@ejemplo.com',
  };
}

export default async function NewPoemEditorPage() {
  const user = await getCurrentSessionUser();

  if (!user?.id) {
    redirect('/login');
  }

  const freshWorkspace = {
    isNewDraft: true,
    poem: {
      id: null,
      title: 'Poema sin título',
      current_branch: 'main',
    },
    activeBranch: 'main',
    branches: [{ name: 'main' }],
    commits: [],
  };

  return (
    <main className="min-h-screen bg-slate-100 py-6">
      <PoemLexicalEditor
        user={user}
        poemId={null}
        initialWorkspace={freshWorkspace}
      />
    </main>
  );
}