import { createRoot } from 'react-dom/client';
import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/800.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './styles/global.css';
import './styles/home.css';
import './styles/pages.css';
import './styles/app.css';
import './styles/motion.css';
import './styles/espace.css';
import App from './App.jsx';
import { applyTheme } from './lib/theme.js';

applyTheme(); // la palette est posée avant le premier affichage

createRoot(document.getElementById('root')).render(<App />);
