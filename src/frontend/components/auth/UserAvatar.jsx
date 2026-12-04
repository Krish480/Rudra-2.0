"use client";

import { useState } from "react";

/**
 * Shared user avatar displaying Google profile image with automatic initial-letter fallback.
 */
export default function UserAvatar({ user, sizeClass = "w-8 h-8 text-xs", roundedClass = "rounded-xl" }) {
  const [failed, setFailed] = useState(false);
  const initial = (user?.username || "U").charAt(0).toUpperCase();

  if (user?.avatarUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt={`${user.username || "User"} avatar`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} ${roundedClass} object-cover border border-[var(--accent-color)]/35 shrink-0 shadow-sm`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center shrink-0 font-bold text-white bg-gradient-to-tr from-[var(--accent-color)] to-orange-400 shadow-sm select-none`}
    >
      {initial}
    </div>
  );
}
