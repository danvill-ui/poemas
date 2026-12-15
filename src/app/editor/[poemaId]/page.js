import React from 'react';
import { notFound } from 'next/navigation';
import PoemLexicalEditor from '../_components/PoemLexicalEditor';
import { cargarPoemaEditorService } from '../_lib/poemEditorService';

export const dynamic = 'force-dynamic';

export default async function ExistingPoemEditorPage(props) {
  const params = await props.params;
  const poemaId = params?.poemaId || null;

  let workspace = null;
  try {
    workspace = await cargarPoemaEditorService(poemaId);
  } catch (error) {
    console.error('Error al cargar el poema en el editor:', error);
    notFound();
  }

  if (!workspace) {
    notFound();
  }

  return (
    <main className="min-h-screen py-6">
      <PoemLexicalEditor
        poemaId={poemaId}
        initialWorkspace={workspace}
      />
    </main>
  );
}
