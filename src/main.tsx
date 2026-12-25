import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installApiAuthObserver } from './authUi';
import './styles.css';

installApiAuthObserver(window);
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
