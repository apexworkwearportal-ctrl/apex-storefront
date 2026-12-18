"use client";
// Puts the <style jsx> styles (the header, mega menus) into the page's HTML when it is built on the
// server. Without it they were only added once the page's scripts ran, so the header changed size
// and the whole page jumped down/up a moment after opening. (Next.js "CSS-in-JS" guide.)
import { useState } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { StyleRegistry, createStyleRegistry } from "styled-jsx";

export default function StyledJsxRegistry({ children }) {
  // One registry per page render.
  const [registry] = useState(() => createStyleRegistry());

  useServerInsertedHTML(() => {
    const styles = registry.styles();
    registry.flush();
    return <>{styles}</>;
  });

  return <StyleRegistry registry={registry}>{children}</StyleRegistry>;
}
