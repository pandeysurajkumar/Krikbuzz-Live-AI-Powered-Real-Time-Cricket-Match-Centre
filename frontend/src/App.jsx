import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { SignupPage } from './pages/SignupPage.jsx';
import { LiveMatchPage } from './pages/LiveMatchPage.jsx';
import { CommentaryPage } from './pages/CommentaryPage.jsx';
import { PredictionsPage } from './pages/PredictionsPage.jsx';
import { LeaderboardPage } from './pages/LeaderboardPage.jsx';
import { ChatPage } from './pages/ChatPage.jsx';
import { AskMatchPage } from './pages/AskMatchPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            <Route path="/match/:id" element={<LiveMatchPage />} />
            <Route path="/match/:id/commentary" element={<CommentaryPage />} />
            <Route path="/match/:id/predictions" element={<PredictionsPage />} />
            <Route path="/match/:id/leaderboard" element={<LeaderboardPage />} />
            <Route path="/match/:id/chat" element={<ChatPage />} />
            <Route path="/match/:id/ask" element={<AskMatchPage />} />

            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
