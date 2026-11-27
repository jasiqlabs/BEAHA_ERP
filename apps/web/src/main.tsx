import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './shared/theme.css';

const target = document.getElementById('root');
if (!target) throw new Error('Application mount unavailable.');
// US-001 technical entry only. No authenticated UI or fabricated business state.
// The actual approved login flow is owned by US-002.
createRoot(target).render(<StrictMode>{null}</StrictMode>);
