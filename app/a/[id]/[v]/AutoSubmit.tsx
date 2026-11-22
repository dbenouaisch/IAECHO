"use client";

import { useEffect, useRef } from "react";

/** Envoie le formulaire dès l'ouverture dans un vrai navigateur : les robots qui pré-chargent les liens des mails n'exécutent pas ce code. */
export default function AutoSubmit({ formId }: { formId: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
  }, [formId]);
  return null;
}
