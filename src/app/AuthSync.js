"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useDispatch } from "react-redux";
import { clearUserState, setSessionUser } from "@/lib/store/userSlice";

export default function AuthSync() {
  const { data: session, status } = useSession();
  const dispatch = useDispatch();

  useEffect(() => {
    if (status === "loading") return;

    if (status === "unauthenticated" || !session?.user) {
      dispatch(clearUserState());
      return;
    }

    dispatch(setSessionUser(session.user));
  }, [session, status, dispatch]);

  return null;
}