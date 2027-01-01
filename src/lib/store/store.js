// lib/store/index.js
import { configureStore } from '@reduxjs/toolkit';
import poemaReducer from './Slice';
import poemReducer from './poem/poemSlice';
import palabraReducer from './palabraSlice';
import searchReducer from './searchSlice'; 
import userReducer from './userSlice'; // Importa el reducer del usuario
import commentReducer from './comments/commentsSlice'; // Importa el reducer de comentarios
import likeReducer from './like/likeSlice'; // Importa el reducer de likes

export const store = configureStore({
  reducer: {
    poema: poemaReducer,   // estado para poema
    poem: poemReducer, // estado para poema
    palabra: palabraReducer, // estado para palabra
    search: searchReducer,  // 👈 2. Añade el estado para la búsqueda
    user: userReducer, // estado para usuario
    comments: commentReducer, // estado para comentarios
    likes: likeReducer, // estado para likes
  }
});