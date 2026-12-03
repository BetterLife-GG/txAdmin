import { useEffect, useRef } from "react";
import { hotkeyEventListener } from "@/lib/hotkeyEventListener";
import { useActiveServerSlug } from "@/hooks/servers";

type Props = {
    legacyUrl: string;
};

export default function Iframe({ legacyUrl }: Props) {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [activeServerSlug] = useActiveServerSlug();

    const urlParams = new URLSearchParams(location.search ?? '');
    if (window.txConsts.isWebInterface && activeServerSlug) {
        urlParams.set('server', activeServerSlug);
    }
    const queryStr = urlParams.toString() ? `?${urlParams.toString()}` : '';
    const hashParams = location.hash ?? '';
    const legacyPrefix = window.txConsts.isWebInterface ? '/legacy/' : './legacy/';

    useEffect(() => {
        if (!iframeRef.current) return;
        iframeRef.current.contentWindow?.addEventListener('keydown', hotkeyEventListener);
    }, []);

    return (
        <iframe
            key={`${legacyUrl}:${activeServerSlug}`}
            ref={iframeRef}
            id="legacyPageIframe"
            src={`${legacyPrefix}${legacyUrl}${queryStr}${hashParams}`}
            className="w-full"
        ></iframe>
    );
}
