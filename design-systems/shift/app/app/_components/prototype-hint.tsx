"use client"

// Explains a control that exists only in the prototype, such as "Start over"
// or the dashboard version switch. The tooltip belongs to the control itself:
// pass the control as the child, and hovering or focusing it shows the note.
// The small info mark goes inside the control (see PrototypeMark).
import { cloneElement, isValidElement } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export function PrototypeTip({ text, children }: { text: string; children: React.ReactElement }) {
  if (!isValidElement(children)) return children
  return (
    <Tooltip>
      <TooltipTrigger render={cloneElement(children)} />
      <TooltipContent className="max-w-64">{text}</TooltipContent>
    </Tooltip>
  )
}

/** The info mark shown inside a prototype-only control. */
export function PrototypeMark() {
  return (
    <HugeiconsIcon
      icon={InformationCircleIcon}
      strokeWidth={1.75}
      data-icon="inline-start"
      aria-hidden
      className="size-4 opacity-60"
    />
  )
}
