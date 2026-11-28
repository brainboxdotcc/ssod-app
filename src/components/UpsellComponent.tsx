import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { AppLauncher } from '@capacitor/app-launcher';
import { isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import { getPremiumHandover } from '../premium';
import './UpsellComponent.css';

interface UpsellComponentProps {
	text: string;
	className?: string;
	disabled?: boolean;
}

export default function UpsellComponent({
	text,
	className = 'upsell-link',
	disabled = false,
}: UpsellComponentProps) {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState('');

	const handover = async () => {
		if (pending || disabled) return;

		setPending(true);
		setError('');

		const native = Capacitor.isNativePlatform();
		const desktop = isTauri();
		let tab: Window | null = null;

		try {
			if (!native && !desktop) {
				tab = window.open('about:blank', '_blank');

				if (!tab) {
					throw new Error('Please allow pop-ups and try again.');
				}

				tab.opener = null;
			}

			const url = await getPremiumHandover();

			if (native) {
				const result = await AppLauncher.openUrl({ url });

				if (!result.completed) {
					throw new Error('Unable to open your browser.');
				}
			} else if (desktop) {
				await openUrl(url);
			} else if (tab && !tab.closed) {
				tab.location.replace(url);
			} else {
				throw new Error('The browser tab was closed.');
			}
		} catch (e) {
			tab?.close();
			setError(
				e instanceof Error
					? e.message
					: 'Unable to open the premium website.'
			);
		} finally {
			setPending(false);
		}
	};

	return (
		<>
			<button
				type="button"
				className={className}
				disabled={disabled || pending}
				aria-busy={pending}
				onClick={handover}
			>
				{pending ? 'Connecting…' : text}
			</button>
			{error && (
				<span className="upsell-error" role="alert">
					{error}
				</span>
			)}
		</>
	);
}