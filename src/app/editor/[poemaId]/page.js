import React from 'react';
import { notFound } from 'next/navigation';
import PoemLexicalEditor from '../_components/PoemLexicalEditor';
import ScorePoemButton from '../_components/scorePoemButton';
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

  const poema = workspace.poema || workspace;
  const initialScores =
    poema?.eco != null || poema?.transgresion != null || poema?.katarsis != null
      ? {
          eco: poema.eco,
          transgresion: poema.transgresion,
          katarsis: poema.katarsis,
        }
      : null;

  return (
    <main className="py-6">
      <ScorePoemButton poemaId={poemaId} initialScores={initialScores} />
      <PoemLexicalEditor
        poemaId={poemaId}
        initialWorkspace={workspace}
      />
    </main>
  );
}