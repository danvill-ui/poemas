import React from 'react';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  FORMAT_TEXT_COMMAND,
  UNDO_COMMAND,
  REDO_COMMAND,
  $getRoot,
  $createTextNode,
} from 'lexical';

import { EstrofaNode, $createEstrofaNode } from './nodes/estrofaNode';
import { VersoNode, $createVersoNode } from './nodes/versoNode';
import { WordClickPlugin } from './plugins/wordClickPlugin';
import { EnterPlugin } from './plugins/EnterPlugin';
import { PastePlugin } from './plugins/PastePlugin';

const theme = {
  paragraph: 'mb-4 text-base sm:text-lg font-normal font-sans leading-relaxed',
  estrofa: 'poema-estrofa mb-6 block',
  verso: 'poema-verso block break-words',
};

function InitialContentPlugin() {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    editor.update(() => {
      const root = $getRoot();
      if (root.getChildrenSize() === 0) {
        const estrofa = new EstrofaNode();
        const verso = new VersoNode();
        const textNode = $createTextNode('');
        verso.append(textNode);
        estrofa.append(verso);
        root.append(estrofa);
        textNode.select(0, 0);
      }
    });
  }, [editor]);

  return null;
}

function ToolbarPlugin() {
  const [editor] = useLexicalComposerContext();

  const formatText = (formatType) => {
    editor.update(() => {
      editor.dispatchCommand(FORMAT_TEXT_COMMAND, formatType);
    });
  };

  const btnBase =
    'min-h-[44px] min-w-[44px] px-3 bg-white border border-gray-300 rounded-md active:bg-gray-200 hover:bg-gray-100 text-sm shadow-sm flex items-center justify-center shrink-0 touch-manipulation select-none';

  return (
    <div
      role="toolbar"
      aria-label="Formato de poema"
      className="sticky top-0 z-10 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar border-b border-gray-200 bg-gray-50/95 backdrop-blur p-2 mb-3 rounded-t-md"
    >
      <button
        type="button"
        aria-label="Negrita"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => formatText('bold')}
        className={`${btnBase} font-bold`}
      >
        B
      </button>
      <button
        type="button"
        aria-label="Cursiva"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => formatText('italic')}
        className={`${btnBase} italic`}
      >
        I
      </button>
      <button
        type="button"
        aria-label="Subrayado"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => formatText('underline')}
        className={`${btnBase} underline`}
      >
        U
      </button>

      <div className="h-6 w-[1px] bg-gray-300 mx-0.5 shrink-0" aria-hidden="true" />

      <button
        type="button"
        aria-label="Deshacer"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
        className={btnBase}
      >
        Deshacer
      </button>
      <button
        type="button"
        aria-label="Rehacer"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
        className={btnBase}
      >
        Rehacer
      </button>
    </div>
  );
}

export default function EditorPoema() {
  const initialConfig = {
    namespace: 'EditorPoesia',
    theme,
    nodes: [EstrofaNode, VersoNode],
    onError: (error) => {
      console.error(error);
    },
    editorState: () => {
      const root = $getRoot();
      if (root.getFirstChild() === null) {
        const estrofa = $createEstrofaNode();
        const verso = $createVersoNode();
        estrofa.append(verso);
        root.append(estrofa);
      }
    },
  };

  const manejarClicPalabra = (palabra) => {
    console.log('--- PALABRA SELECCIONADA ---', palabra);
  };

  const handleEditorChange = (editorState) => {
    editorState.read(() => {
      const jsonStructure = editorState.toJSON();
      console.log('--- ESTRUCTURA JSON LEXICAL ---', JSON.stringify(jsonStructure, null, 2));
    });
  };

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div className="editor-container w-full max-w-full border rounded-lg p-2.5 sm:p-4 shadow-sm bg-white">
        <ToolbarPlugin />
        <div className="relative">
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                aria-label="Cuerpo del poema"
                className="outline-none min-h-[260px] sm:min-h-[300px] text-base sm:text-lg font-normal font-sans leading-relaxed px-2 sm:px-3 py-2 break-words [overflow-wrap:anywhere]"
              />
            }
            placeholder={
              <div className="pointer-events-none select-none text-gray-400 text-base sm:text-lg px-2 sm:px-3 py-2 absolute top-0 left-0">
                Escribe tu poema...
              </div>
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
        <HistoryPlugin />
        <InitialContentPlugin />
        <EnterPlugin />
        <PastePlugin />
        <WordClickPlugin onWordClick={manejarClicPalabra} />
        <OnChangePlugin onChange={handleEditorChange} />
      </div>
    </LexicalComposer>
  );
}