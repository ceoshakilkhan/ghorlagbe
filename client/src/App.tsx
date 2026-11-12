import { useState } from "react";
import { Dashboard } from "./components/Dashboard";
import { PublicHome } from "./components/PublicHome";
import { useAuth } from "./hooks/useAuth";

export function App() {
  const { user, signIn, signOut } = useAuth();
  const [showDashboard, setShowDashboard] = useState(false);

  if (showDashboard && user) {
    return (
      <Dashboard
        user={user}
        onLogout={signOut}
        onHome={() => setShowDashboard(false)}
      />
    );
  }
  return (
    <PublicHome
      isAuthenticated={Boolean(user)}
      onAuth={(response) => {
        signIn(response);
        setShowDashboard(true);
      }}
      onDashboard={() => setShowDashboard(true)}
      onLogout={signOut}
    />
  );
}
