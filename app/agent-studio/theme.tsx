import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Moon, Sun } from "lucide-react";

const preference = "xiangjiang.studio.appearance";
const Theme = createContext(false);
let temporary: boolean | undefined;

function isDay() {
  if (temporary !== undefined) return temporary;
  try {
    return localStorage.getItem(preference) === "light";
  } catch {
    return false;
  }
}
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(preference, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(preference, update);
  };
}
export function Appearance({ children }: { children: ReactNode }) {
  const day = useSyncExternalStore(subscribe, isDay, () => false);
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (meta) meta.content = day ? "#f7f8fa" : "#131417";
  }, [day]);
  return (
    <Theme.Provider value={day}>
      <div className="studioShell" data-theme={day ? "light" : "dark"}>
        {children}
      </div>
    </Theme.Provider>
  );
}
export function useDay() {
  return useContext(Theme);
}
export function ThemeButton() {
  const day = useDay();
  const title = day ? "切换至夜间模式" : "切换至日间模式";
  function change() {
    try {
      localStorage.setItem(preference, day ? "dark" : "light");
      temporary = undefined;
    } catch {
      temporary = !day;
    }
    window.dispatchEvent(new Event(preference));
  }
  return (
    <button
      type="button"
      className="themeButton"
      onClick={change}
      title={title}
      aria-label={title}
    >
      {day ? <Moon /> : <Sun />}
    </button>
  );
}
