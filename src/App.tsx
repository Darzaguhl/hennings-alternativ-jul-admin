import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Vakter from './pages/Vakter'
import Roller from './pages/Roller'
import Innsjekk from './pages/Innsjekk'
import Live from './pages/Live'
import Kart from './pages/Kart'
import Ledere from './pages/Ledere'
import Planlegging from './pages/Planlegging'
import Arbeidspakker from './pages/Arbeidspakker'
import Kjorelister from './pages/Kjorelister'
import Arrangement from './pages/Arrangement'
import Frivillige from './pages/Frivillige'
import Frivillig from './pages/Frivillig'
import Historikk from './pages/Historikk'
import Oppgaver from './pages/Oppgaver'
import Lager from './pages/Lager'
import Team from './pages/Team'
import Givere from './pages/Givere'
import Henvendelser from './pages/Henvendelser'
import Paameldinger from './pages/Paameldinger'
import Artister from './pages/Artister'
import Program from './pages/Program'
import Hotell from './pages/Hotell'
import Matplan from './pages/Matplan'
import AcceptInvite from './pages/AcceptInvite'
import Skjerm from './pages/Skjerm'
import MatSkjerm from './pages/MatSkjerm'
import Veggskjerm from './pages/Veggskjerm'
import MatServ from './pages/MatServ'
import MatServOppsett from './pages/MatServOppsett'
import Profil from './pages/Profil'
import Tilbakemeldinger from './pages/Tilbakemeldinger'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
          {/* The screen at the entrance: its own secret link, nobody signed in. */}
          <Route path="/skjerm" element={<Skjerm />} />
          <Route path="/matskjerm" element={<MatSkjerm />} />
          <Route path="/veggskjerm" element={<Veggskjerm />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="profil" element={<Profil />} />
              <Route path="vakter" element={<Vakter />} />
              <Route path="frivillige" element={<Frivillige />} />
              <Route path="frivillige/:id" element={<Frivillig />} />
              <Route path="innsjekk" element={<Innsjekk />} />
              <Route path="planlegging" element={<Planlegging />} />
              <Route path="tilbakemeldinger" element={<Tilbakemeldinger />} />
              <Route path="ledere" element={<Ledere />} />
              <Route path="arbeidspakker" element={<Arbeidspakker />} />
              <Route path="kjorelister" element={<Kjorelister />} />
              {/* Bemanning became a section of Oppgaver. */}
              <Route path="bemanning" element={<Navigate to="/oppgaver" replace />} />
              <Route path="live" element={<Live />} />
              <Route path="kart" element={<Kart />} />
              <Route path="roller" element={<Roller />} />
              <Route path="arrangement" element={<Arrangement />} />
              <Route path="historikk" element={<Historikk />} />
              <Route path="oppgaver" element={<Oppgaver />} />
              <Route path="lager" element={<Lager />} />
              <Route path="team" element={<Team />} />
              <Route path="oppmote" element={<Navigate to="/historikk" replace />} />
              <Route path="givere" element={<Givere />} />
              <Route path="henvendelser" element={<Henvendelser />} />
              <Route path="paameldinger" element={<Paameldinger />} />
              <Route path="artister" element={<Artister />} />
              <Route path="program" element={<Program />} />
              <Route path="hotell" element={<Hotell />} />
              <Route path="matplan" element={<Matplan />} />
              <Route path="matserv" element={<MatServ />} />
              <Route path="matserv/oppsett" element={<MatServOppsett />} />
            </Route>
          </Route>
          {/* Catches anything that doesn't match above -- notably
              /index.html, which a plain (non-SPA-aware) redirect rule on
              the host can land a page refresh on instead of the original
              path. Without this, <Routes> renders nothing for an unknown
              path and the user sees a blank page. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
