import '../styles/popup.css';
import { createRoot } from 'react-dom/client';
import { PopupPanel } from './PopupPanel';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<PopupPanel />);
}
