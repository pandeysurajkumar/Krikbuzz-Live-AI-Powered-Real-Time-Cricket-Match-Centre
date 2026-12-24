import { Navbar } from './Navbar.jsx';

export function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
        {children}
      </main>
      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        Krikbuzz Live — Real-Time AI-Powered Cricket Match Centre
      </footer>
    </div>
  );
}
