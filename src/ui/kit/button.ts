import { button as sharedButton, type ButtonOptions as SharedButtonOptions } from "../../../shared/kit/button";
import { icon, type IconName } from "./icons";

export interface ButtonOptions extends SharedButtonOptions {
	/** One of storyForge's named icons (`iconElement` is for any other drawing, and wins). */
	icon?: IconName;
}

/** The shared button, with storyForge's named icons. */
export const button = ({ icon: name, ...options }: ButtonOptions): HTMLButtonElement => sharedButton({ ...options, iconElement: options.iconElement ?? (name ? icon(name) : undefined) });
