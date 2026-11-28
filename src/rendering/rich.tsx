import React, { useEffect, useState } from 'react';
import { spriteText } from './sprites';
import { AnsiBlock } from './ansi';
import { ChatBlock } from '../components/ChatBlock';
import { ZoomableImage } from '../components/ZoomableImage';
import UpsellComponent from '../components/UpsellComponent';

function DiscordTimestamp({ seconds, format }: { seconds: number; format: string }) {
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		if (format !== 'R') return;
		const interval = window.setInterval(() => setNow(Date.now()), 15000);
		return () => window.clearInterval(interval);
	}, [format]);

	const date = new Date(seconds * 1000);
	const locale = navigator.language || 'en-GB';
	if (!Number.isFinite(date.getTime())) return null;

	let label: string;
	if (format === 'R') {
		const delta = (date.getTime() - now) / 1000;
		const abs = Math.abs(delta);
		const [unit, divisor]: [Intl.RelativeTimeFormatUnit, number] =
			abs < 60 ? ['second', 1] :
			abs < 3600 ? ['minute', 60] :
			abs < 86400 ? ['hour', 3600] :
			abs < 2592000 ? ['day', 86400] :
			abs < 31536000 ? ['month', 2592000] : ['year', 31536000];
		label = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
			.format(Math.round(delta / divisor), unit);
	} else {
		const options: Intl.DateTimeFormatOptions =
			format === 't' ? { hour: 'numeric', minute: '2-digit' } :
			format === 'T' ? { hour: 'numeric', minute: '2-digit', second: '2-digit' } :
			format === 'd' ? { day: '2-digit', month: '2-digit', year: 'numeric' } :
			format === 'D' ? { day: 'numeric', month: 'long', year: 'numeric' } :
			format === 'F' ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' } :
			{ day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' };
		label = new Intl.DateTimeFormat(locale, options).format(date);
	}

	return <time dateTime={date.toISOString()} title={date.toLocaleString(locale)}>{label}</time>;
}

function richLink(href: string, text: React.ReactNode): React.ReactNode {
	let hostname = '';

	try {
		hostname = new URL(href).hostname;
	} catch {
		// Retain normal link handling.
	}

	if (hostname === 'premium.ssod.org' || hostname === 'dev-premium.ssod.org') {
		return <UpsellComponent text={text} />;
	}

	return (
		<a href={href} target="_blank" rel="noopener noreferrer">
			{text}
		</a>
	);
}

function richInline(text: string): React.ReactNode[] {
	const output: React.ReactNode[] = [];
	const markers: [string, string, string][] = [
		['***', 'strong', 'em'],
		['___', 'u', 'em'],
		['**', 'strong', ''],
		['__', 'u', ''],
		['~~', 'del', ''],
		['||', 'span', 'spoiler'],
		['*', 'em', ''],
		['_', 'em', ''],
	];

	const append = (value: React.ReactNode) => {
		output.push(<React.Fragment key={output.length}>{value}</React.Fragment>);
	};

	const plain = (value: string) => {
		if (value) {
			append(spriteText(value));
		}
	};

	let cursor = 0;
	let buffer = '';

	const flush = () => {
		plain(buffer);
		buffer = '';
	};

	while (cursor < text.length) {
		const rest = text.slice(cursor);

		if (rest[0] === '\\' && rest.length > 1 && /[\\*_~|`\[\]()#>!-]/.test(rest[1])) {
			buffer += rest[1];
			cursor += 2;
			continue;
		}

		const timestamp = /^<t:(-?\d+)(?::([tTdDfFR]))?>/.exec(rest);
		if (timestamp) {
			const seconds = Number(timestamp[1]);
			if (Number.isFinite(seconds) && Number.isFinite(seconds * 1000) &&
				Math.abs(seconds * 1000) <= 8.64e15) {
				flush();
				append(<DiscordTimestamp seconds={seconds} format={timestamp[2] || 'f'} />);
				cursor += timestamp[0].length;
				continue;
			}
		}

		const code = /^(`+)([\s\S]*?)\1(?!`)/.exec(rest);
		if (code && !code[2].includes('\n')) {
			flush();
			append(<code>{code[2]}</code>);
			cursor += code[0].length;
			continue;
		}

		const link = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/.exec(rest);
		if (link) {
			flush();

			const imageUrl = /\.(?:png|jpe?g|gif|webp|avif)(?:[?#]|$)/i.test(link[2]);

			append(
				imageUrl ? (
					<ZoomableImage className="inline-image" src={link[2]} alt={link[1]} />
				) : (
					richLink(link[2], richInline(link[1]))
				)
			);

			cursor += link[0].length;
			continue;
		}
		
		const angle = /^<(https?:\/\/[^\s>]+)>/.exec(rest);
		if (angle) {
			flush();
			append(
				richLink(angle[1], angle[1])
			);
			cursor += angle[0].length;
			continue;
		}

		const url = /^https?:\/\/[^\s<>]+/.exec(rest);
		if (url) {
			const address = url[0].replace(/[.,;!?]+$/, '');
			flush();
			append(
				richLink(address, address)
			);
			cursor += address.length;
			continue;
		}

		let matched = false;

		for (const [marker, tag, extra] of markers) {
			if (!rest.startsWith(marker)) {
				continue;
			}

			if (marker === '_' && cursor > 0 && /[\w]/.test(text[cursor - 1])) {
				continue;
			}

			let end = cursor + marker.length;

			while ((end = text.indexOf(marker, end)) >= 0) {
				const escaped = text[end - 1] === '\\';
				const empty = end === cursor + marker.length;
				const insideWord = marker === '_' && /[\w]/.test(text[end + 1] || '');
				const longerMarker =
					(marker === '*' || marker === '_') && (text[end - 1] === marker || text[end + 1] === marker);

				if (!escaped && !empty && !insideWord && !longerMarker) {
					break;
				}

				end += marker.length;
			}

			if (end < 0) {
				continue;
			}

			flush();

			const inner = richInline(text.slice(cursor + marker.length, end));

			if (extra === 'em') {
				append(React.createElement(tag, {}, <em>{inner}</em>));
			} else if (extra === 'spoiler') {
				append(
					<span className="discord-spoiler" title="Spoiler">
						{inner}
					</span>
				);
			} else {
				append(React.createElement(tag, {}, inner));
			}

			cursor = end + marker.length;
			matched = true;
			break;
		}

		if (matched) {
			continue;
		}

		buffer += text[cursor++];
	}

	flush();
	return output;
}

function richLines(text: string): React.ReactNode[] {
	const lines = text.split('\n');
	const blocks: React.ReactNode[] = [];
	let i = 0;

	const bullet = /^(\s*)([-*])\s+(.+)$/;
	const numbered = /^(\s*)(\d+)[.)]\s+(.+)$/;

	while (i < lines.length) {
		const line = lines[i];
		const heading = /^(#{1,3})[ \t]+(.+?)\s*$/.exec(line);

		if (heading) {
			blocks.push(
				React.createElement(`h${heading[1].length}`, { key: i, className: 'discord-heading' }, richInline(heading[2]))
			);
			i++;
			continue;
		}

		if (line.startsWith('-# ')) {
			blocks.push(
				<div key={i} className="discord-subtext">
					{richInline(line.slice(3))}
				</div>
			);
			i++;
			continue;
		}

		if (line.startsWith('>>> ')) {
			blocks.push(
				<blockquote key={i} className="discord-quote">
					{richLines([line.slice(4), ...lines.slice(i + 1)].join('\n'))}
				</blockquote>
			);
			break;
		}

		if (/^>\s?/.test(line)) {
			const quoted: string[] = [];
			const key = i;

			while (i < lines.length && /^>\s?/.test(lines[i])) {
				quoted.push(lines[i++].replace(/^>\s?/, ''));
			}

			blocks.push(
				<blockquote key={key} className="discord-quote">
					{richLines(quoted.join('\n'))}
				</blockquote>
			);
			continue;
		}

		const firstBullet = bullet.exec(line);
		const firstNumber = numbered.exec(line);

		if (firstBullet || firstNumber) {
			const ordered = !!firstNumber;
			const key = i;
			const items: React.ReactNode[] = [];
			const pattern = ordered ? numbered : bullet;
			const depth = (firstNumber || firstBullet)![1].length;
			const start = firstNumber ? Number(firstNumber[2]) : 1;

			while (i < lines.length) {
				const item = pattern.exec(lines[i]);

				if (!item || item[1].length !== depth) {
					break;
				}

				items.push(<li key={i}>{richInline(item[3])}</li>);
				i++;
			}

			blocks.push(
				ordered ? (
					<ol key={key} className="discord-list" start={start}>
						{items}
					</ol>
				) : (
					<ul key={key} className="discord-list">
						{items}
					</ul>
				)
			);
			continue;
		}

		blocks.push(
			<React.Fragment key={i}>
				{richInline(line)}
				{i < lines.length - 1 && <br />}
			</React.Fragment>
		);
		i++;
	}

	return blocks;
}

export function rich(text: string, chat?: { onProfile: (username: string) => void; response: unknown; currentUsername: string | null }): React.ReactNode[] {
	const blocks: React.ReactNode[] = [];
	const fences = /```([^\n`]*)\n([\s\S]*?)```/g;
	let cursor = 0;
	let match: RegExpExecArray | null;

	while ((match = fences.exec(text)) !== null) {
		if (match.index > cursor) {
			blocks.push(<React.Fragment key={blocks.length}>{richLines(text.slice(cursor, match.index))}</React.Fragment>);
		}

		const language = match[1].trim().toLowerCase();

		blocks.push(
			language === 'ansi' ? (
				chat ? <ChatBlock key={blocks.length} text={match[2]} {...chat} /> : <AnsiBlock key={blocks.length} text={match[2]} />
			) : (
				<pre className="ansi-block" key={blocks.length}>
					<code>{match[1] ? match[1].trim() : ''}<br />{match[2] ? match[2].trim() : ''}</code>
				</pre>
			)
		);

		cursor = fences.lastIndex;
	}

	if (cursor < text.length) {
		blocks.push(<React.Fragment key={blocks.length}>{richLines(text.slice(cursor))}</React.Fragment>);
	}

	return blocks;
}
