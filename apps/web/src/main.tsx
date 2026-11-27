import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import './shared/theme.css';
const target = document.getElementById('root');
if (!target) throw new Error('Application mount unavailable.');
createRoot(target).render(<StrictMode><App/></StrictMode>);
