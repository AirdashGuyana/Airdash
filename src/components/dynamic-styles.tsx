import { initializeFirebase } from '@/firebase/server-init';
import { AppearanceSettings } from '@/lib/types';
import { doc, getDoc } from 'firebase/firestore';

async function getAppearanceSettings() {
    try {
        const { firestore } = initializeFirebase();
        if (!firestore) return null;
        const settingsRef = doc(firestore, "appearance_settings", "main");
        const docSnap = await getDoc(settingsRef);
        if (docSnap.exists()) {
            return docSnap.data() as AppearanceSettings;
        }
        return null;
    } catch (error) {
        console.error("Error fetching appearance settings on server:", error);
        return null;
    }
}

export async function DynamicStyles() {
    const appearanceSettings = await getAppearanceSettings();
    if (!appearanceSettings) return null;

    const { light, dark } = appearanceSettings;

    let lightVars: string[] = [];
    if (light) {
        if(light.primary) lightVars.push(`--primary: ${light.primary};`);
        if(light.background) lightVars.push(`--background: ${light.background};`);
        if(light.accent) lightVars.push(`--accent: ${light.accent};`);
    }

    let darkVars: string[] = [];
    if (dark) {
        if(dark.primary) darkVars.push(`--primary: ${dark.primary};`);
        if(dark.background) darkVars.push(`--background: ${dark.background};`);
        if(dark.accent) darkVars.push(`--accent: ${dark.accent};`);
    }
    
    // Also need to update chart colors if primary is changed
    if (light?.primary) lightVars.push(`--chart-1: ${light.primary};`);
    if (dark?.primary) darkVars.push(`--chart-1: ${dark.primary};`);

    const styles = `
      :root { ${lightVars.join(' ')} }
      .dark { ${darkVars.join(' ')} }
    `;

    return <style dangerouslySetInnerHTML={{ __html: styles }} />;
}
