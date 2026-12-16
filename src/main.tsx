import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './shared/theme';
import './styles/tokens.css';
import './styles/glows.css';
import './styles/components.css';
import './styles/mobile.css';
import './styles/desktop.css';
import './styles/blogs.css';
import './styles/sheet.css';
import './styles/cut.css';
// Last: the theme layer that converts the two layout sheets (see the file).
import './styles/ascii.css';
import './styles/polish.css';
import './styles/work.css';
import './styles/boot.css';
import './styles/fx.css';
import './styles/feedback.css';
import './styles/contact.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
