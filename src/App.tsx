import { useCallback, useEffect, useState } from 'react';
import { AboutSection } from './components/AboutSection';
import { AdminPanel } from './components/AdminPanel';
import { BookingSection } from './components/BookingSection';
import { BtuCalculatorSection } from './components/BtuCalculatorSection';
import { CancellationPage } from './components/CancellationPage';
import { ContactSection } from './components/ContactSection';
import { FaqSection } from './components/FaqSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { Navbar, type AppView } from './components/Navbar';
import { ServicesSection } from './components/ServicesSection';

function getViewFromPath(pathname: string): AppView {
  if (pathname === '/cancelar') return 'cancel';
  if (pathname === '/admin') return 'admin';
  return 'home';
}

function getCodeFromLocation(): string {
  if (typeof window === 'undefined') return '';
  if (window.location.pathname !== '/cancelar') return '';
  const code = new URLSearchParams(window.location.search).get('code');
  return code ? code.trim().toUpperCase() : '';
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() =>
    getViewFromPath(window.location.pathname)
  );
  const [cancelInitialCode, setCancelInitialCode] = useState<string>(() =>
    getCodeFromLocation()
  );

  useEffect(() => {
    const onPopState = () => {
      setActiveView(getViewFromPath(window.location.pathname));
      const codeFromUrl = getCodeFromLocation();
      if (codeFromUrl) {
        setCancelInitialCode(codeFromUrl);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (view: AppView, sectionId?: string, cancelCode?: string) => {
      setActiveView(view);
      const basePath =
        view === 'cancel' ? '/cancelar' : view === 'admin' ? '/admin' : '/';
      const targetUrl =
        view === 'cancel' && cancelCode
          ? `/cancelar?code=${encodeURIComponent(cancelCode)}`
          : basePath;

      if (window.location.pathname + window.location.search !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }

      if (view === 'home' && sectionId) {
        requestAnimationFrame(() => {
          setTimeout(() => {
            const el = document.getElementById(sectionId);
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }, 40);
        });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const handleGoToCancel = useCallback(
    (code?: string) => {
      const normalized = code ? code.trim().toUpperCase() : '';
      setCancelInitialCode(normalized);
      navigate('cancel', undefined, normalized || undefined);
    },
    [navigate]
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <Navbar activeView={activeView} onNavigate={navigate} />

      <div className="flex-1">
        {activeView === 'cancel' ? (
          <CancellationPage
            initialCode={cancelInitialCode}
            onBackHome={() => navigate('home', 'inicio')}
            onGoToBooking={() => navigate('home', 'agendamento')}
          />
        ) : activeView === 'admin' ? (
          <AdminPanel onBackHome={() => navigate('home', 'inicio')} />
        ) : (
          <main>
            <HeroSection
              onScheduleClick={() => navigate('home', 'agendamento')}
              onCancelClick={() => handleGoToCancel()}
            />
            <ServicesSection
              onBookHigienizacao={() => navigate('home', 'agendamento')}
              onOpenBtuCalculator={() => navigate('home', 'calculadora-btu')}
            />
            <BtuCalculatorSection />
            <BookingSection onGoToCancel={handleGoToCancel} />
            <AboutSection />
            <FaqSection
              onGoToBooking={() => navigate('home', 'agendamento')}
              onGoToCancel={() => handleGoToCancel()}
            />
            <ContactSection />
          </main>
        )}
      </div>

      <Footer onNavigate={navigate} />
    </div>
  );
}
