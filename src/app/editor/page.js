import React from 'react';
import PoemLexicalEditor from './_components/PoemLexicalEditor';
import { crearWorkspaceVacio } from './_lib/poemEditorService';

export const dynamic = 'force-dynamic';

export default async function NewPoemEditorPage() {
  const workspace = crearWorkspaceVacio();

  return (
    <main className="min-h-screen py-6">
      <PoemLexicalEditor
        poemaId={null}
        initialWorkspace={workspace}
      />
    </main>
  );
}
