"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { signInAsDemoMember } from "./actions";

export function DemoLoginButton() {
  const [pending, setPending] = useState(false);

  const handleClick = async () => {
    setPending(true);
    try {
      await signInAsDemoMember();
      // A full load, not router.push: the client session store (header) must re-read the cookie the action set.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/elections");
    } catch {
      setPending(false);
      toast.error("Could not start the demo. Please try again.");
    }
  };

  return (
    <div className="w-full max-w-sm space-y-2">
      <Button
        type="button"
        variant="outline"
        className="w-full hover:cursor-pointer"
        disabled={pending}
        onClick={handleClick}
      >
        {pending ? <Loader /> : "Try the demo"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Sign in as a sample member who can vote. No account needed.
      </p>
    </div>
  );
}
