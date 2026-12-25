import { asciiMode } from "../ui/glyphs"

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
export const ASCII_SPINNER_FRAMES = ["|", "/", "-", "\\"]
export const spinnerFrames = () => (asciiMode() ? ASCII_SPINNER_FRAMES : SPINNER_FRAMES)
