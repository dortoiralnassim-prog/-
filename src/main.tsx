import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import PublicBookingPage from './components/PublicBookingPage.tsx';
import './index.css';

const isPublicBookingRoute = window.location.pathname === '/booking' || window.location.pathname === '/حجز';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPublicBookingRoute ? <PublicBookingPage /> : <App />}
  </StrictMode>,
);
