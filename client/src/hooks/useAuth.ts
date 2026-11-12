import { useState } from "react";
import { authStorage } from "../lib/storage";
import type { AuthResponse, User } from "../types";

export function useAuth() {
  const [user, setUser] = useState<User | null>(() => authStorage.getUser());

  const signIn = (response: AuthResponse) => {
    authStorage.save(response.data.token, response.data.user);
    setUser(response.data.user);
  };

  const signOut = () => {
    authStorage.clear();
    setUser(null);
  };

  return { user, signIn, signOut };
}
