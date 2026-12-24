// Made from web/src/dashboard/ by "npm run dashboard". Do not edit.
var DOCUMENT = "pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|gif|mp4|mp3";
var PROGRAM = "exe|scr|com|bat|cmd|pif|vbs|vbe|js|jse|wsf|hta|ps1|msi|msix|lnk|jar|apk|apks|apkm|xapk|dll|cpl|reg|sh|docm|xlsm|pptm";
var DOUBLE = new RegExp(`\\.(${DOCUMENT})[\\s_]*\\.(${PROGRAM})$`, "i");
var RISKY = new RegExp(`\\.(${PROGRAM})$`, "i");
var FILE_NAME = /^[^/:?#@]+\.(exe|scr|bat|cmd|pif|vbs|vbe|jse|wsf|hta|ps1|msi|lnk|apk|apks|apkm|xapk|jar|x?html?|shtml|mhtml?|svg)[\s.]*$/i;
var WEB_FILE = /\.(x?html?|shtml|mhtml?|svg)$/i;
var ARCHIVE = /\.(zip|rar|7z|iso|img|cab|gz|tar)$/i;
var HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
var HIDDEN_ALL = new RegExp(HIDDEN.source, "g");
var SHORTENERS = /* @__PURE__ */ new Set([
	"bit.ly",
	"tinyurl.com",
	"t.co",
	"is.gd",
	"v.gd",
	"cutt.ly",
	"rebrand.ly",
	"ow.ly",
	"shorturl.at",
	"rb.gy"
]);
var within = (host, domain) => host === domain || host.endsWith(`.${domain}`);
function build(findings, match) {
	if (match?.status === "active") return {
		level: "red",
		findings: [{ reason: "known" }, ...findings],
		match
	};
	const level = findings.some((f) => f.reason === "appMix") ? "high" : "yellow";
	if (match) return {
		level,
		findings: [{ reason: match.status === "disputed" ? "underReview" : "listedBefore" }, ...findings],
		match
	};
	if (findings.length) return {
		level,
		findings
	};
	return {
		level: "grey",
		findings: [{ reason: "notFound" }]
	};
}
/** An active entry wins over an old or disputed one. */
function pick(list, test) {
	const hits = list.filter(test);
	return hits.find((i) => i.status === "active") ?? hits[0];
}
function refang(text) {
	return text.replace(/^hxxp/i, "http").replace(/\[:\]/g, ":").replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]/gi, ".");
}
function parseLink(text) {
	const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^(javascript|data|file|blob|vbscript|mailto|tel):/i.test(text);
	try {
		const url = new URL(hasScheme ? text : `https://${text}`);
		if (hasScheme && !/^https?:$/.test(url.protocol)) return url;
		return url.hostname.includes(".") || url.hostname.startsWith("[") ? url : null;
	} catch {
		return null;
	}
}
/** Ignores http/https, letter case of the host, "#..." and any user name. */
function linkKey(url) {
	return `${url.host.replace(/\.(?=:|$)/, "")}${url.pathname}${url.search}`;
}
function fold(text) {
	return text.toLowerCase().replace(/rn/g, "m").replace(/vv/g, "w").replace(/0/g, "o").replace(/[1i]/g, "l").replace(/3/g, "e").replace(/5/g, "s");
}
/** True when one insert, delete, change or neighbour swap turns a into b. */
function oneEdit(a, b) {
	if (a === b || Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && a[i] === b[i]) i++;
	if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
	if (a.slice(i + 1) === b.slice(i + 1)) return true;
	return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}
/** Checks every part of the host name, with and without hyphens and dots. */
function lookAlike(host, brands) {
	if (brands.some((b) => [...b.domains, ...b.ignore ?? []].some((d) => within(host, d)))) return void 0;
	const labels = host.split(".").filter((label) => !label.startsWith("xn--"));
	const words = labels.flatMap((label) => label.split("-")).filter(Boolean);
	const joined = words.map((_, i) => fold(words.slice(i, i + 8).join("")));
	const whole = [...words, ...labels.map((label) => label.replace(/-/g, ""))];
	for (const brand of brands) {
		const near = whole.filter((word) => word.length >= 6 && !brand.ignore?.includes(word));
		if (brand.names.some((name) => {
			const folded = fold(name);
			return joined.some((text) => text.startsWith(folded)) || words.some((word) => fold(word).includes(folded)) || near.some((word) => oneEdit(word, name));
		}) || brand.words?.some((word) => words.includes(word))) return brand.domains[0];
	}
}
/** Pages on Google and Facebook that only send the visitor to another website. */
function forwards(host, path) {
	return /^(www\.)?google\.com(\.kh)?$/.test(host) && path === "/url" || /^lm?\.facebook\.com$/.test(host);
}
/** Finds a bank's name in the name of a Telegram account or channel. */
function telegramName(host, path, brands) {
	const own = /^([a-z0-9_]+)\.t\.me$/.exec(host)?.[1];
	if (!own && !/^(www\.)?(t|telegram)\.me$/.test(host)) return void 0;
	const name = (own ?? path.replace(/^\/s\//, "/").split("/")[1] ?? "").toLowerCase();
	if (name.startsWith("+") || name === "joinchat") return void 0;
	const parts = name.split("_");
	return brands.find((b) => !b.anyone && (b.names.some((n) => fold(name.replace(/_/g, "")).includes(fold(n))) || b.words?.some((w) => parts.some((p) => p.startsWith(w) && !b.ignore?.some((i) => p.startsWith(i))))))?.domains[0];
}
function nameFindings(name) {
	const clean = name.replace(HIDDEN_ALL, "").replace(/[\s.]+$/, "");
	const found = [];
	if (HIDDEN.test(name)) found.push({ reason: "hiddenCharacters" });
	if (DOUBLE.test(clean)) found.push({ reason: "doubleExtension" });
	const risky = RISKY.exec(clean);
	if (/\.apk$/i.test(clean)) found.push({ reason: "appFile" });
	else if (risky) found.push({
		reason: "riskyType",
		detail: `.${risky[1].toLowerCase()}`
	});
	const web = WEB_FILE.exec(clean);
	if (web) found.push({
		reason: "webFile",
		detail: `.${web[1].toLowerCase()}`
	});
	const archive = ARCHIVE.exec(clean);
	if (archive) found.push({
		reason: "archive",
		detail: `.${archive[1].toLowerCase()}`
	});
	return found;
}
/** Returns null when the text is not a link, domain or SHA-256 hash. */
function checkText(input, indicators, brands) {
	const raw = input.trim();
	if (!raw || raw.length > 2048) return null;
	if (/^[a-f0-9]{64}$/i.test(raw)) return checkHash(raw, indicators);
	if (FILE_NAME.test(refang(raw))) return build(nameFindings(refang(raw)));
	const url = parseLink(refang(raw.replace(HIDDEN_ALL, "")));
	if (!url) return null;
	const findings = [];
	if (HIDDEN.test(raw)) findings.push({ reason: "hiddenCharacters" });
	if (!/^https?:$/.test(url.protocol)) {
		findings.push({
			reason: "notWebLink",
			detail: url.protocol
		});
		return build(findings);
	}
	const host = url.hostname.replace(/\.$/, "");
	const key = linkKey(url);
	const match = pick(indicators, (i) => {
		if (i.type === "domain") return within(host, i.value);
		if (i.type === "ip") return host.replace(/^\[|\]$/g, "") === i.value;
		if (i.type !== "url") return false;
		const listed = parseLink(i.value);
		return listed !== null && linkKey(listed) === key;
	});
	if (url.username || url.password) findings.push({
		reason: "hiddenAddress",
		detail: host
	});
	if (/^\d+(\.\d+){3}$/.test(host) || host.startsWith("[")) findings.push({ reason: "ipAddress" });
	if (host.split(".").some((l) => l.startsWith("xn--"))) findings.push({
		reason: "specialLetters",
		detail: host
	});
	const brand = lookAlike(host, brands);
	if (brand) findings.push({
		reason: "lookAlike",
		detail: brand
	});
	const account = telegramName(host, url.pathname, brands);
	if (account) findings.push({
		reason: "telegramName",
		detail: account
	});
	if (SHORTENERS.has(host.replace(/^www\./, "")) || forwards(host, url.pathname)) findings.push({ reason: "shortLink" });
	let file = url.pathname.split("/").pop() ?? "";
	try {
		file = decodeURIComponent(file);
	} catch {}
	if (nameFindings(file).some((f) => f.reason !== "webFile")) findings.push({
		reason: "riskyLinkFile",
		detail: file.slice(0, 100)
	});
	const official = brands.find((b) => b.domains.some((d) => within(host, d)) && !b.notOfficial?.some((d) => within(host, d)));
	if (official && !match && !findings.length && !url.port) {
		const about = [{
			reason: "official",
			detail: host
		}];
		if (official.anyone) about.push({ reason: "anyoneCanPost" });
		return {
			level: "official",
			brand: official.label,
			findings: about
		};
	}
	return build(findings, match);
}
function checkHash(hash, indicators, findings = []) {
	const wanted = hash.toLowerCase();
	return build(findings, pick(indicators, (i) => i.type === "sha256" && i.value === wanted));
}
// src/lib/signs.ts
var SIGNS = [
	[
		"askMoney",
		/\b(?:send|transfer|lend|loan|wire|pay|need|borrow|deposit)\b(?!\s+you\b)[^!?\n]{0,40}(?:\$|៛|\b(?:usd|khr|dollars?|money|riels?|cash|deposit|fee)\b)/i,
		/(?:ផ្ញើ|វេរ|ផ្ទេរ|ខ្ចី|បង់|ត្រូវការ).{0,30}(?:លុយ|ប្រាក់(?!ខែ)|ដុល្លារ|រៀល|\$|៛)/
	],
	[
		"askCode",
		/\b(?:send|give|tell|share|forward|provide|reply with|what is|what's)\b[^.!?\n]{0,40}\b(?:otp|pin|cvv|passwords?|passcode|codes?)\b|\bcodes?\b[^!?\n]{0,30}\b(?:send|forward|give|tell) (?:it|me)\b/i,
		/(?:ផ្ញើ|ប្រាប់|ផ្តល់|ចែករំលែក).{0,30}(?:កូដ|ពាក្យសម្ងាត់|លេខសម្ងាត់|OTP|PIN)|កូដ.{0,30}(?:ផ្ញើ|ប្រាប់|ឱ្យ).{0,10}(?:មក|ខ្ញុំ)/i
	],
	[
		"newNumber",
		/\bnew (?:phone )?number\b|\bchanged my number\b|\b(?:lost|broke|dropped) my phone\b|\bphone (?:is|was|got) (?:lost|broken|stolen)\b/i,
		/លេខថ្មី|(?:ប្តូរ|ដូរ)លេខ|(?:បាត់|ខូច)ទូរស័ព្ទ|ទូរស័ព្ទ.{0,10}(?:បាត់|ខូច)/
	],
	[
		"accountThreat",
		/\baccount\b[^.!?\n]{0,20}\b(?:locked|blocked|suspended|closed)\b/i,
		/គណនី.{0,25}(?:បិទ|ផ្អាក|ចាក់សោ)/
	],
	[
		"urgent",
		/\b(?:urgent(?:ly)?|immediately|right now|asap|act now|within \d{1,3} (?:minutes?|hours?))\b/i,
		/បន្ទាន់|ភ្លាមៗ|ប្រញាប់/
	],
	[
		"prize",
		/\b(?:you(?:'ve| have)? won|winner|lottery|prize|lucky draw)\b/i,
		/ឈ្នះ|រង្វាន់|(?:^|[^ះ])ឆ្នោត/
	],
	[
		"job",
		/\b(?:part[- ]time|online|remote|easy) (?:job|work)\b|\bwork(?:ing)? (?:from|at) home\b|\bjob offer\b|\b(?:we are|we're|now) hiring\b/i,
		/ការងារ.{0,5}(?:ក្រៅម៉ោង|អនឡាញ|ងាយ)|ធ្វើការ(?:ពី|នៅ)ផ្ទះ|ជ្រើសរើសបុគ្គលិក/
	],
	[
		"invest",
		/\b(?:invest(?:ment|ing|or)?s?|trading|forex|crypto(?:currency)?|bitcoin)\b/i,
		/វិនិយោគ|ដាក់ទុន|គ្រីបតូ/
	],
	[
		"easyMoney",
		/\b(?:earn|make|income|profits?|commission|returns?)\b[^!?\n]{0,20}\d[^!?\n]{0,15}(?:\/|\b(?:per|an?|each|every) )(?:day|hour|week)\b|\bdaily (?:profits?|income|returns?)\b|\bguaranteed? [^.!?\n]{0,20}(?:profits?|returns?|income)\b|\b(?:profits?|returns?|income) (?:is |are )?guaranteed\b|\bdouble your money\b|\b(?:no risk|risk[- ]free|easy money)\b/i,
		/(?:ចំណូល|រកបាន|ចំណេញ|កម្រៃ).{0,30}(?:មួយថ្ងៃ|ប្រចាំថ្ងៃ|រាល់ថ្ងៃ|មួយសប្តាហ៍)|ធានា.{0,20}(?:ចំណេញ|ចំណូល)|(?:ចំណូល|ចំណេញ)ខ្ពស់|គ្មានហានិភ័យ/
	],
	[
		"vote",
		/\bvote for\b/i,
		/បោះឆ្នោត/
	]
];
var ADVICE = /\b(?:do not|don't|dont|never|not)\s+(?:send|give|tell|share|forward|provide)\b[^.,;!?\n]*/gi;
var ADVICE_KM = /(?:កុំ|មិនត្រូវ) ?[^\s។,!?]*/g;
/** Finds common signs of a scam in the words of a message, in Khmer and English. */
function findSigns(message) {
	const text = message.replace(/[\u200b-\u200d]/g, "").replace(/’/g, "'").replace(ADVICE, " ").replace(ADVICE_KM, " ");
	const found = SIGNS.filter(([, en, km]) => en.test(text) || km.test(text)).map(([reason]) => reason);
	if (found.includes("vote") && !found.includes("askCode") && /\b(?:otp|codes?)\b|កូដ/i.test(text)) found.push("askCode");
	return found.map((reason) => ({ reason }));
}
var LEVELS = {
	red: 0,
	high: 1,
	yellow: 2,
	careful: 3,
	grey: 4,
	official: 5
};
var EDGES = /^[([{<"'«“‘*_]+|[)\]}>"'»”’*_.,;:!?…]+$/g;
var DOMAIN = /^(?:[\p{L}\p{N}-]{1,63}(?:\.|\[\.\]))+[\p{L}\p{N}-]{2,63}\.?(?:[/:?#].*)?$/u;
var FILE = /\.(exe|scr|bat|cmd|pif|vbs|vbe|jse|wsf|hta|ps1|msi|lnk|apk|apks|xapk|jar|html?|svg)$/i;
/** Finds links and program names in a message. Khmer text can touch a link with no space. */
function findLinks(message) {
	const found = /* @__PURE__ */ new Set();
	for (const word of message.split(/[\s\u1780-\u17ff\u19e0-\u19ff]+/)) {
		const start = word.search(/h(?:tt|xx)ps?(?::|\[:\])\/\//i);
		const text = (start >= 0 ? word.slice(start) : word).replace(EDGES, "");
		if (start >= 0 || DOMAIN.test(text) || FILE.test(text)) found.add(text);
	}
	return [...found];
}
/** Checks one item, or the words and every link of a message. The most serious result comes first. */
function checkMessage(input, indicators, brands) {
	const text = input.trim();
	if (!text || text.length > 1e4) return [];
	const single = !/[\r\n\u1780-\u17ff]/.test(text) && (!/\s/.test(text) || FILE.test(text) && text.length <= 100);
	const checked = [];
	const signs = single ? [] : findSigns(text);
	if (signs.length) {
		const strong = signs.length > 1 || signs.some((sign) => sign.reason === "askCode");
		checked.push({
			text,
			message: true,
			result: {
				level: strong ? "yellow" : "careful",
				findings: signs
			}
		});
	}
	for (const item of single ? [text] : findLinks(text)) {
		const result = checkText(item, indicators, brands);
		if (result) checked.push({
			text: item,
			result
		});
	}
	return checked.sort((a, b) => LEVELS[a.result.level] - LEVELS[b.result.level]);
}
// src/i18n.ts
var appStepsEn = [
	"Do not install it.",
	"Get the app from Google Play, or from the link on the company's official website.",
	"If you already installed it, turn on airplane mode, remove the app and call your bank."
];
var appStepsKm = [
	"កុំដំឡើងវា។",
	"ទាញយកកម្មវិធីពី Google Play ឬពីតំណនៅលើគេហទំព័រផ្លូវការរបស់ក្រុមហ៊ុន។",
	"បើអ្នកបានដំឡើងវារួចហើយ សូមបើករបៀបយន្តហោះ លុបកម្មវិធី ហើយទូរស័ព្ទទៅធនាគាររបស់អ្នក។"
];
var checkStrings = {
	en: {
		levels: {
			red: {
				icon: "danger",
				title: "Known threat",
				steps: [
					"Do not open it. Do not type any password or code.",
					"Delete the message, and warn the person who sent it by phone.",
					"If you already opened it, disconnect from the internet and call your bank. At work, tell your IT team too."
				]
			},
			high: {
				icon: "danger",
				title: "High risk",
				steps: appStepsEn
			},
			yellow: {
				icon: "warning",
				title: "Warning signs",
				steps: [
					"Do not open it yet.",
					"Call the sender on a number you already know, and ask if they sent it.",
					"Not sure? Show it to someone you trust, your bank, or the IT team at work."
				]
			},
			careful: {
				icon: "phone",
				title: "Be careful",
				steps: [
					"This can be a normal message. Check who sent it before you do what it asks.",
					"If it is about money or your account, call the person on a number you already know.",
					"Never share a password or login code."
				]
			},
			grey: {
				icon: "unknown",
				title: "Not found - this does not mean it is safe",
				steps: [
					"If you did not expect it, call the sender before you open it.",
					"Never share a password or login code.",
					"New threats may not be in our list yet."
				]
			},
			official: {
				icon: "globe",
				title: "Matches an official address",
				steps: [
					"Never share a password, PIN or login code with anyone.",
					"The message with this link can still be a scam.",
					"To be sure, type the address yourself."
				]
			}
		},
		reasons: {
			known: "It matches an entry in our published threat list.",
			listedBefore: "It was in our threat list before. The entry is no longer active.",
			underReview: "It is in our list, but someone asked for a correction and we are reviewing it.",
			hiddenAddress: "The link hides its real address. It really goes to:",
			ipAddress: "The link uses numbers instead of a website name.",
			specialLetters: "The website name uses special letters that can imitate normal ones:",
			hiddenCharacters: "It contains hidden characters that can disguise a name.",
			lookAlike: "The name looks like a well-known website, but it is not the one we have on record:",
			shortLink: "This link sends you to another address. You cannot see which one.",
			notWebLink: "This is not a normal website link:",
			riskyLinkFile: "The link points to a file type that can carry harmful programs:",
			doubleExtension: "The name has two endings. It pretends to be a document, but it is a program.",
			riskyType: "This file type can run programs on your device:",
			archive: "This is a packed file. Look at what is inside before you open anything:",
			reallyProgram: "This file is really a Windows program, but its name does not say so.",
			tooLarge: "The file is over 100 MB, so we could not compare it with our threat list.",
			appFile: "This is an Android app. A file like this skips the checks of the official app store.",
			appMix: "It asks for several powers that apps use to steal from bank accounts. Some real apps use them too.",
			appScreen: "It can ask to read your screen and press buttons for you.",
			appSms: "It can ask to read your SMS, including bank codes.",
			appNotifications: "It can ask to read your notifications, including login codes.",
			appOverlay: "It can ask to show windows over other apps, such as a fake login page.",
			appAdmin: "It can ask for device control, which makes it hard to remove.",
			appInstall: "It can ask to install other apps.",
			appHidden: "Another app is hidden inside it:",
			unreadable: "We could not look inside this file. It may be damaged, or built to block checks.",
			payment: "This is a payment code. The name inside can be false. Before you pay, check the name that your bank app shows. The code says:",
			programInside: "This packed file has a program inside:",
			askMoney: "It asks for money.",
			askCode: "It asks for a password or code. Banks and Telegram never need you to send one.",
			newNumber: "It talks about a lost phone or a new number. Thieves often say this when they pretend to be someone you know.",
			urgent: "It asks you to hurry. Scams do this so that you do not stop to check.",
			prize: "It talks about a prize.",
			accountThreat: "It says your account will be closed or blocked.",
			job: "It offers a job online or from home.",
			invest: "It talks about investing or trading.",
			easyMoney: "It promises fast or certain money. Real jobs and investments cannot promise this.",
			vote: "It asks you to vote for someone. Thieves use false votes to steal Telegram accounts.",
			webFile: "This file opens as a web page. Thieves send files like this to show a false login page:",
			anyoneCanPost: "Anyone can publish on this website, so a page or account there can still be a scam.",
			official: "This is the address we have on record:",
			telegramName: "This Telegram name uses the name of a bank, but anyone can choose such a name. Look for the real account on the official website:",
			emptyFile: "This file is empty, so there is nothing inside to check. The download may not have finished.",
			notFound: "It is not in our list, and we saw no common warning signs."
		},
		item: "What you checked",
		details: "Technical details",
		appId: "App ID",
		permissions: "Permissions it asks for",
		noPermissions: "None",
		appSteps: appStepsEn,
		why: "Why",
		next: "What to do next",
		sample: "SAMPLE DATA for testing. This is not a real threat.",
		research: "From public research, not our own finding.",
		readReport: "Read the report",
		messageSteps: [
			"Do not send money or any code.",
			"Call the person on the number you used before, not a number from the message.",
			"If you already sent money or a code, call your bank now."
		],
		official: (brand) => `Matches ${brand}'s official address`,
		found: (links, shown) => `${links === 1 ? "1 link" : `${links} links`} found in the message.${shown < links ? ` Only the ${shown} most serious results are shown.` : " The most serious result is open. Tap the others to read them."}`,
		copy: "Copy result",
		copied: "Copied",
		again: "New check",
		noQr: "We found no QR code in this picture. Try a clearer or closer picture.",
		qrText: "This QR code holds text, not a link:",
		qrFrom: "QR code",
		emptyInput: "Paste a link or message first.",
		notPicture: "This is not a picture that your browser can open. Choose a photo or screenshot, such as a JPG or PNG.",
		badInput: "We found no link and no common scam signs here. It can still be a scam. If it asks for money or a code, call the person first.",
		working: "Checking on your device...",
		fileError: "We could not read this file. It was not checked."
	},
	km: {
		levels: {
			red: {
				icon: "danger",
				title: "ការគំរាមកំហែងដែលគេស្គាល់",
				steps: [
					"កុំបើកវា។ កុំវាយបញ្ចូលពាក្យសម្ងាត់ ឬលេខកូដ (OTP) ណាមួយ។",
					"លុបសារនោះ ហើយទូរស័ព្ទប្រាប់អ្នកដែលបានផ្ញើវា។",
					"បើអ្នកបានបើកវារួចហើយ សូមផ្តាច់អ៊ីនធឺណិត ហើយទូរស័ព្ទទៅធនាគាររបស់អ្នក។ នៅកន្លែងធ្វើការ សូមប្រាប់ក្រុម IT ផងដែរ។"
				]
			},
			high: {
				icon: "danger",
				title: "ហានិភ័យខ្ពស់",
				steps: appStepsKm
			},
			yellow: {
				icon: "warning",
				title: "មានសញ្ញាព្រមាន",
				steps: [
					"កុំទាន់បើកវា។",
					"ទូរស័ព្ទទៅអ្នកផ្ញើតាមលេខដែលអ្នកស្គាល់ ហើយសួរថាតើពួកគេបានផ្ញើវាមែនឬទេ។",
					"មិនប្រាកដ? សូមបង្ហាញវាទៅមនុស្សដែលអ្នកទុកចិត្ត ធនាគាររបស់អ្នក ឬក្រុម IT នៅកន្លែងធ្វើការ។"
				]
			},
			careful: {
				icon: "phone",
				title: "សូមប្រុងប្រយ័ត្ន",
				steps: [
					"នេះអាចជាសារធម្មតា។ សូមពិនិត្យថាអ្នកណាផ្ញើវា មុនពេលធ្វើតាម។",
					"បើវានិយាយអំពីប្រាក់ ឬគណនីរបស់អ្នក សូមទូរស័ព្ទទៅបុគ្គលនោះតាមលេខដែលអ្នកស្គាល់។",
					"កុំចែករំលែកពាក្យសម្ងាត់ ឬលេខកូដ (OTP)។"
				]
			},
			grey: {
				icon: "unknown",
				title: "មិនមានក្នុងបញ្ជីរបស់យើង - នេះមិនមានន័យថាវាមានសុវត្ថិភាពទេ",
				steps: [
					"បើអ្នកមិនបានរង់ចាំវា សូមទូរស័ព្ទទៅអ្នកផ្ញើមុនពេលបើក។",
					"កុំចែករំលែកពាក្យសម្ងាត់ ឬលេខកូដ (OTP)។",
					"ការគំរាមកំហែងថ្មីៗ ប្រហែលជាមិនទាន់មានក្នុងបញ្ជីរបស់យើងទេ។"
				]
			},
			official: {
				icon: "globe",
				title: "ត្រូវនឹងអាសយដ្ឋានផ្លូវការ",
				steps: [
					"កុំចែករំលែកពាក្យសម្ងាត់ លេខ PIN ឬលេខកូដ (OTP) ជាមួយនរណាម្នាក់។",
					"សារដែលមានតំណនេះនៅតែអាចជាការបោកប្រាស់។",
					"ដើម្បីឱ្យប្រាកដ សូមវាយអាសយដ្ឋានដោយខ្លួនឯង។"
				]
			}
		},
		reasons: {
			known: "វាត្រូវនឹងទិន្នន័យក្នុងបញ្ជីគំរាមកំហែងដែលយើងបានផ្សាយ។",
			listedBefore: "វាធ្លាប់មានក្នុងបញ្ជីរបស់យើង ប៉ុន្តែឥឡូវមិនសកម្មទៀតទេ។",
			underReview: "វាមានក្នុងបញ្ជីរបស់យើង ប៉ុន្តែមានគេស្នើសុំកែតម្រូវ ហើយយើងកំពុងពិនិត្យ។",
			hiddenAddress: "តំណនេះលាក់អាសយដ្ឋានពិត។ វានាំទៅកាន់៖",
			ipAddress: "តំណនេះប្រើលេខជំនួសឈ្មោះគេហទំព័រ។",
			specialLetters: "ឈ្មោះគេហទំព័រប្រើអក្សរពិសេសដែលអាចក្លែងជាអក្សរធម្មតា៖",
			hiddenCharacters: "វាមានតួអក្សរលាក់ដែលអាចបន្លំឈ្មោះ។",
			lookAlike: "ឈ្មោះនេះស្រដៀងនឹងគេហទំព័រល្បី ប៉ុន្តែមិនមែនជាគេហទំព័រដែលយើងមានក្នុងបញ្ជីទេ៖",
			shortLink: "តំណនេះនាំអ្នកទៅអាសយដ្ឋានផ្សេង។ អ្នកមិនអាចមើលឃើញថាទៅណាទេ។",
			notWebLink: "នេះមិនមែនជាតំណគេហទំព័រធម្មតាទេ៖",
			riskyLinkFile: "តំណនេះនាំទៅប្រភេទឯកសារដែលអាចផ្ទុកកម្មវិធីគ្រោះថ្នាក់៖",
			doubleExtension: "ឈ្មោះមានកន្ទុយពីរ។ វាធ្វើពុតជាឯកសារ ប៉ុន្តែវាជាកម្មវិធី។",
			riskyType: "ប្រភេទឯកសារនេះអាចដំណើរការកម្មវិធីលើឧបករណ៍របស់អ្នក៖",
			archive: "នេះជាឯកសារបង្រួម។ សូមមើលអ្វីនៅខាងក្នុងមុនពេលបើក៖",
			reallyProgram: "ឯកសារនេះពិតជាកម្មវិធី Windows ប៉ុន្តែឈ្មោះរបស់វាមិនបង្ហាញដូច្នេះទេ។",
			tooLarge: "ឯកសារធំជាង 100 MB ដូច្នេះយើងមិនអាចប្រៀបធៀបវាជាមួយបញ្ជីគំរាមកំហែងរបស់យើងទេ។",
			appFile: "នេះជាកម្មវិធី Android។ ឯកសារបែបនេះរំលងការត្រួតពិនិត្យរបស់ហាងកម្មវិធីផ្លូវការ។",
			appMix: "វាសុំសិទ្ធិច្រើនយ៉ាងដែលកម្មវិធីចោរប្រើដើម្បីលួចប្រាក់ពីគណនីធនាគារ។ កម្មវិធីពិតខ្លះក៏ប្រើវាដែរ។",
			appScreen: "វាអាចសុំមើលអេក្រង់របស់អ្នក និងចុចប៊ូតុងជំនួសអ្នក។",
			appSms: "វាអាចសុំអានសារ SMS របស់អ្នក រួមទាំងលេខកូដធនាគារ (OTP)។",
			appNotifications: "វាអាចសុំអានការជូនដំណឹងរបស់អ្នក រួមទាំងលេខកូដ (OTP)។",
			appOverlay: "វាអាចសុំបង្ហាញផ្ទាំងពីលើកម្មវិធីផ្សេង ដូចជាទំព័រចូលគណនីក្លែងក្លាយ។",
			appAdmin: "វាអាចសុំគ្រប់គ្រងឧបករណ៍ ដែលធ្វើឱ្យពិបាកលុបវា។",
			appInstall: "វាអាចសុំដំឡើងកម្មវិធីផ្សេងទៀត។",
			appHidden: "មានកម្មវិធីមួយទៀតលាក់នៅខាងក្នុង៖",
			unreadable: "យើងមិនអាចមើលខាងក្នុងឯកសារនេះបានទេ។ វាអាចខូច ឬត្រូវបានបង្កើតឡើងដើម្បីរារាំងការពិនិត្យ។",
			payment: "នេះជាកូដទូទាត់ប្រាក់។ ឈ្មោះនៅខាងក្នុងអាចក្លែងក្លាយ។ មុនពេលបង់ប្រាក់ សូមពិនិត្យឈ្មោះដែលកម្មវិធីធនាគាររបស់អ្នកបង្ហាញ។ កូដនេះសរសេរថា៖",
			programInside: "ឯកសារបង្រួមនេះមានកម្មវិធីនៅខាងក្នុង៖",
			askMoney: "វាសុំប្រាក់។",
			askCode: "វាសុំពាក្យសម្ងាត់ ឬលេខកូដ (OTP)។ ធនាគារ និង Telegram មិនដែលត្រូវការឱ្យអ្នកផ្ញើវាទេ។",
			newNumber: "វានិយាយអំពីការបាត់ទូរស័ព្ទ ឬលេខថ្មី។ ចោរនិយាយបែបនេះពេលក្លែងជាមនុស្សដែលអ្នកស្គាល់។",
			urgent: "វាសុំឱ្យអ្នកប្រញាប់។ ចោរធ្វើបែបនេះ ដើម្បីកុំឱ្យអ្នកឈប់ពិនិត្យ។",
			prize: "វានិយាយអំពីរង្វាន់។",
			accountThreat: "វាប្រាប់ថាគណនីរបស់អ្នកនឹងត្រូវបិទ ឬផ្អាក។",
			job: "វាផ្តល់ការងារតាមអនឡាញ ឬធ្វើពីផ្ទះ។",
			invest: "វានិយាយអំពីការវិនិយោគ ឬការជួញដូរ។",
			easyMoney: "វាសន្យាប្រាក់លឿន ឬប្រាក់ចំណេញប្រាកដ។ ការងារ និងការវិនិយោគពិតមិនអាចសន្យាបែបនេះទេ។",
			vote: "វាសុំឱ្យអ្នកបោះឆ្នោតឱ្យនរណាម្នាក់។ ចោរប្រើការបោះឆ្នោតក្លែងក្លាយដើម្បីលួចគណនី Telegram។",
			webFile: "ឯកសារនេះបើកជាទំព័រគេហទំព័រ។ ចោរផ្ញើឯកសារបែបនេះដើម្បីបង្ហាញទំព័រចូលគណនីក្លែងក្លាយ៖",
			anyoneCanPost: "នរណាក៏អាចផ្សាយនៅលើគេហទំព័រនេះបានដែរ ដូច្នេះទំព័រ ឬគណនីនៅទីនោះនៅតែអាចជាការបោកប្រាស់។",
			official: "នេះជាអាសយដ្ឋានដែលយើងមានក្នុងបញ្ជី៖",
			telegramName: "ឈ្មោះ Telegram នេះប្រើឈ្មោះធនាគារ ប៉ុន្តែនរណាក៏អាចជ្រើសឈ្មោះបែបនេះបានដែរ។ សូមរកគណនីពិតនៅលើគេហទំព័រផ្លូវការ៖",
			emptyFile: "ឯកសារនេះទទេ ដូច្នេះគ្មានអ្វីនៅខាងក្នុងសម្រាប់ពិនិត្យទេ។ ការទាញយកប្រហែលជាមិនទាន់ចប់។",
			notFound: "វាមិនមានក្នុងបញ្ជីរបស់យើង ហើយយើងមិនឃើញសញ្ញាព្រមានទូទៅទេ។"
		},
		item: "អ្វីដែលអ្នកបានពិនិត្យ",
		details: "ព័ត៌មានបច្ចេកទេស",
		appId: "អត្តសញ្ញាណកម្មវិធី (App ID)",
		permissions: "សិទ្ធិដែលវាសុំ",
		noPermissions: "គ្មាន",
		appSteps: appStepsKm,
		why: "មូលហេតុ",
		next: "អ្វីដែលត្រូវធ្វើបន្ទាប់",
		sample: "ទិន្នន័យគំរូសម្រាប់សាកល្បង។ នេះមិនមែនជាការគំរាមកំហែងពិតទេ។",
		research: "មកពីការស្រាវជ្រាវសាធារណៈ មិនមែនជាការរកឃើញរបស់យើងទេ។",
		readReport: "អានរបាយការណ៍",
		messageSteps: [
			"កុំផ្ញើប្រាក់ ឬលេខកូដ (OTP) ណាមួយ។",
			"ទូរស័ព្ទទៅបុគ្គលនោះតាមលេខដែលអ្នកធ្លាប់ប្រើ មិនមែនលេខក្នុងសារទេ។",
			"បើអ្នកបានផ្ញើប្រាក់ ឬលេខកូដរួចហើយ សូមទូរស័ព្ទទៅធនាគាររបស់អ្នកឥឡូវនេះ។"
		],
		official: (brand) => `ត្រូវនឹងអាសយដ្ឋានផ្លូវការរបស់ ${brand}`,
		found: (links, shown) => `រកឃើញតំណ ${links} ក្នុងសារ។${shown < links ? ` បង្ហាញតែលទ្ធផលធ្ងន់ធ្ងរបំផុត ${shown}។` : " លទ្ធផលធ្ងន់ធ្ងរបំផុតបើករួចហើយ។ ចុចលើលទ្ធផលផ្សេងទៀតដើម្បីអាន។"}`,
		copy: "ចម្លងលទ្ធផល",
		copied: "បានចម្លង",
		again: "ពិនិត្យថ្មី",
		noQr: "យើងរកមិនឃើញកូដ QR ក្នុងរូបភាពនេះទេ។ សូមសាកល្បងរូបភាពច្បាស់ជាងនេះ។",
		qrText: "កូដ QR នេះមានអត្ថបទ មិនមែនតំណទេ៖",
		qrFrom: "កូដ QR",
		emptyInput: "សូមបិទភ្ជាប់តំណ ឬសារជាមុនសិន។",
		notPicture: "ឯកសារនេះមិនមែនជារូបភាពដែលអាចបើកបានទេ។ សូមជ្រើសរើសរូបថត ឬរូបថតអេក្រង់ ដូចជា JPG ឬ PNG។",
		badInput: "យើងរកមិនឃើញតំណ ឬសញ្ញាបោកប្រាស់ទូទៅនៅទីនេះទេ។ វានៅតែអាចជាការបោកប្រាស់។ បើវាសុំប្រាក់ ឬលេខកូដ សូមទូរស័ព្ទទៅបុគ្គលនោះជាមុនសិន។",
		working: "កំពុងពិនិត្យលើឧបករណ៍របស់អ្នក...",
		fileError: "យើងមិនអាចអានឯកសារនេះបានទេ។ វាមិនត្រូវបានពិនិត្យទេ។"
	}
};
// src/data/brands.json
var brands_default = [
	{
		"names": ["ababank"],
		"words": ["aba"],
		"label": "ABA Bank",
		"domains": ["ababank.com"],
		"ignore": [
			"aba.com",
			"aba.org",
			"abacus",
			"abandon",
			"abaya",
			"ababa",
			"abalone",
			"abate"
		]
	},
	{
		"names": ["acledabank", "acleda"],
		"label": "ACLEDA Bank",
		"domains": ["acledabank.com.kh"]
	},
	{
		"names": ["wingbank"],
		"label": "Wing Bank",
		"domains": ["wingbank.com.kh"]
	},
	{
		"names": ["canadiabank"],
		"words": ["canadia"],
		"label": "Canadia Bank",
		"domains": ["canadiabank.com.kh"],
		"ignore": ["canadianbank", "canadian"]
	},
	{
		"names": ["camcert"],
		"label": "CamCERT",
		"domains": ["camcert.gov.kh"]
	},
	{
		"names": ["telegram"],
		"label": "Telegram",
		"anyone": true,
		"domains": ["telegram.org", "telegram.me"],
		"notOfficial": ["telegram.me"]
	},
	{
		"names": ["facebook"],
		"label": "Facebook",
		"anyone": true,
		"domains": ["facebook.com"]
	},
	{
		"names": ["google"],
		"label": "Google",
		"anyone": true,
		"domains": [
			"google.com",
			"google.com.kh",
			"googleapis.com",
			"googleusercontent.com"
		],
		"notOfficial": ["googleapis.com", "googleusercontent.com"]
	}
];
// src/dashboard/checker.ts
/** The checker of the website, for the reviewers' dashboard. */
/** The API shows links and hidden characters in a safe form. The checker needs the text as it was sent. */
function asSent(shown) {
	return shown.replace(/\\u(200[ef]|202[a-e]|206[6-9])/g, (_, code) => String.fromCharCode(parseInt(code, 16))).replace(/hxxp(?=s?:)/gi, "http").replaceAll("[.]", ".");
}
var defang = (text) => text.replace(/http(?=s?:)/gi, "hxxp").replace(/\.(?=[\p{L}\p{N}])/gu, "[.]");
function check(kind, shown, indicators) {
	const text = asSent(shown).replace(/^@(?=\w+$)/, kind === "telegram" ? "t.me/" : "@");
	const t = checkStrings.en;
	return checkMessage(text, indicators, brands_default).map(({ text: item, result, message }) => ({
		level: result.level,
		title: result.brand ? t.official(result.brand) : t.levels[result.level].title,
		about: message ? "" : kind === "file" ? shown : defang(item),
		reasons: result.findings.map((f) => t.reasons[f.reason] + (f.detail ? ` ${defang(f.detail)}` : ""))
	}));
}
// src/dashboard/ui.ts
function $(id) {
	const node = document.getElementById(id);
	if (!node) throw new Error(`The page has no part called ${id}`);
	return node;
}
var CATEGORIES = {
	bank: "Fake bank",
	job: "Fake job",
	money: "Asks for money",
	account: "Account theft",
	file: "Harmful file or app",
	other: "Other"
};
var KINDS = {
	link: "Link",
	message: "Message",
	file: "File",
	telegram: "Telegram name"
};
var APPS = {
	telegram: "Telegram",
	sms: "SMS",
	facebook: "Facebook",
	email: "Email",
	other: "Other"
};
var STATUS = {
	waiting: "Waiting",
	evidence: "Needs evidence",
	approved: "Approved",
	rejected: "Rejected"
};
var listed;
async function checkAll(items) {
	const list = listed ??= await api("indicators");
	return new Map(items.map((i) => [i.id, check(i.kind, i.value, list)]));
}
var plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
var dayName = (day) => new Date(day).toLocaleDateString("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC"
});
var timeName = (time) => new Date(time).toLocaleString("en-GB", {
	dateStyle: "medium",
	timeStyle: "short"
});
var say = (text = "") => {
	$("message").textContent = text;
};
var tell = (text) => {
	$("live").textContent = text;
};
var ApiError = class extends Error {
	status;
	constructor(message, status) {
		super(message);
		this.status = status;
	}
};
/** The caller says which type the API sends. The server tests check that this is true. */
async function api(path, body) {
	const response = await fetch(`/v1/${path}`, body === void 0 ? {} : {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body)
	}).catch(() => {
		throw new Error("The server does not answer. Is it running?");
	});
	const data = await response.json().catch(() => ({}));
	if (response.ok) return data;
	const detail = data && typeof data === "object" && "detail" in data ? data.detail : void 0;
	throw new ApiError(response.status >= 500 && response.status !== 503 ? "The server has a problem. Try again." : typeof detail === "string" ? detail : "Something in the form is not right.", response.status);
}
function el(tag, options = {}, ...children) {
	const node = document.createElement(tag);
	const { text, on, ...attributes } = options;
	if (text !== void 0) node.textContent = String(text);
	for (const [event, run] of Object.entries(on ?? {})) node.addEventListener(event, run);
	for (const [name, value] of Object.entries(attributes)) if (value !== void 0 && value !== false) node.setAttribute(name, value === true ? "" : String(value));
	node.append(...children.filter((c) => c !== null && c !== void 0));
	return node;
}
function svg(tag, options = {}, ...children) {
	const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
	for (const [name, value] of Object.entries(options)) node.setAttribute(name, String(value));
	node.append(...children);
	return node;
}
function select(label, value, choices, onChange) {
	const box = el("select", { on: { change: () => {
		const chosen = choices[box.selectedIndex];
		if (chosen) onChange(chosen[0]);
	} } }, ...choices.map(([v, t]) => el("option", {
		value: v,
		text: t,
		selected: v === value
	})));
	return el("label", { text: label }, box);
}
var table = (label, heads, rows) => el("div", {
	class: "scroll",
	tabindex: 0,
	role: "region",
	"aria-label": label
}, el("table", {}, el("thead", {}, el("tr", {}, ...heads.map((t) => el("th", {
	scope: "col",
	text: t
})))), el("tbody", {}, ...rows.map((cells) => el("tr", {}, ...cells.map((c) => el("td", {}, c)))))));
var tip = $("tip");
var hideTip = () => {
	tip.hidden = true;
};
function showTip(target, text) {
	tip.textContent = text;
	tip.hidden = false;
	const at = target.getBoundingClientRect();
	tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, at.left + at.width / 2 - tip.offsetWidth / 2))}px`;
	tip.style.top = `${Math.max(8, at.top - tip.offsetHeight - 6)}px`;
}
function dayChart(days) {
	const wide = innerWidth > 700, W = wide ? 720 : 360, H = 220, left = 28, top = 10;
	const max = Math.max(4, Math.ceil(Math.max(...days.map((d) => d.reports)) / 4) * 4);
	const y = (n) => top + 186 * (1 - n / max);
	const step = (W - left) / days.length;
	const chart = svg("svg", {
		viewBox: `0 0 ${W} ${H}`,
		class: "chart",
		role: "group",
		"aria-label": "Reports per day"
	});
	const write = (x, at, anchor, text) => {
		const label = svg("text", {
			x,
			y: at,
			"text-anchor": anchor
		});
		label.textContent = text;
		chart.append(label);
	};
	for (let i = 0; i <= 4; i++) {
		const n = max / 4 * i;
		chart.append(svg("line", {
			x1: left,
			x2: W,
			y1: y(n),
			y2: y(n),
			class: "grid-line"
		}));
		write(22, y(n) + 4, "end", String(n));
	}
	const every = Math.ceil(days.length / (wide ? 8 : 4));
	days.forEach(({ day, reports: n }, i) => {
		const width = Math.min(28, step - 2), x = left + i * step + (step - width) / 2, h = y(0) - y(n), r = Math.min(4, h);
		const text = `${dayName(day)}: ${plural(n, "report")}`;
		const group = svg("g", {
			tabindex: 0,
			role: "img",
			"aria-label": text
		}, svg("rect", {
			x: left + i * step,
			y: top,
			width: step,
			height: 186,
			class: "hit"
		}));
		if (n) group.append(svg("path", {
			class: "bar-mark",
			d: `M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`
		}));
		for (const event of ["mouseenter", "focus"]) group.addEventListener(event, () => showTip(group.lastElementChild ?? group, text));
		for (const event of ["mouseleave", "blur"]) group.addEventListener(event, hideTip);
		chart.append(group);
		const last = i === days.length - 1;
		if ((days.length - 1 - i) % every === 0) write(last ? W : left + i * step + step / 2, 214, last ? "end" : "middle", dayName(day));
	});
	return chart;
}
// src/dashboard/views.ts
var PAGE = 50;
var fresh = {
	status: "waiting",
	category: "",
	search: "",
	open: null,
	shown: PAGE
};
var state = {
	days: 14,
	order: "reports",
	...fresh
};
var drafts = /* @__PURE__ */ new Map();
var newCode = null;
var MANY = 5;
var entries = (names) => Object.entries(names);
var ago = (n) => n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
var daysSince = (day, today) => Math.round((Date.parse(today) - Date.parse(day)) / 864e5);
var warning = (found) => {
	const worst = found?.[0];
	return worst && [
		"red",
		"high",
		"yellow"
	].includes(worst.level) ? span(worst.title, "tag") : null;
};
var span = (text, name) => el("span", {
	text,
	class: name
});
function makeViews({ draw, run }) {
	const set = (changes) => {
		Object.assign(state, changes);
		return draw();
	};
	const openReview = (changes) => {
		Object.assign(state, fresh, changes);
		if (location.hash === "#review") draw();
		else location.hash = "#review";
	};
	const act = (text, action, extra = "") => el("button", {
		type: "button",
		class: `button ${extra}`,
		text,
		on: { click: () => run(action) }
	});
	async function overview() {
		const [data, top] = await Promise.all([api(`overview?days=${state.days}`), api(`items?status=waiting&limit=${MANY}`)]);
		const waiting = data.by_status.waiting ?? 0;
		const first = top.items.filter((i) => i.reports >= MANY);
		const found = await checkAll(first);
		const counts = new Map(data.by_category.map((c) => [c.category, c.reports]));
		const types = entries(CATEGORIES).map(([key, name]) => ({
			key,
			name,
			n: counts.get(key) ?? 0
		})).sort((a, b) => b.n - a.n);
		const most = Math.max(1, ...types.map((t) => t.n));
		const late = data.longest_wait > 3;
		return [
			el("div", { class: "brief" }, el("h1", {}, waiting ? `${plural(waiting, "item")} ${waiting === 1 ? "waits" : "wait"} for you. ` : "Nothing waits for you.", first.length ? el("mark", { text: `Start with ${first.length === 1 ? "this one" : `these ${first.length}`}.` }) : null), el("p", { text: waiting ? `The longest wait is ${plural(data.longest_wait, "day")}, and the goal is 3.${late ? " Some items are late." : ""}` : "New reports appear here." })),
			first.length ? el("ul", { class: "panel list first" }, ...first.map((i) => el("li", {}, el("button", {
				type: "button",
				class: "row",
				on: { click: () => openReview({ open: i.id }) }
			}, el("span", { class: "big" }, String(i.reports), el("small", { text: "reports" })), el("span", {}, span(i.value, "value"), el("span", { class: "meta" }, span(CATEGORIES[i.category]), warning(found.get(i.id)), span(`waiting ${plural(i.waiting_days, "day")}`, i.waiting_days > 3 ? "late" : ""))), span("Review", "go"))))) : null,
			el("div", { class: "head sub" }, el("div", {}, el("h2", { text: `${plural(data.reports, "report")} received` }), el("p", {
				class: "muted",
				text: `In the last ${state.days} days. It was ${data.reports_before} in the ${state.days} days before.`
			})), el("div", { class: "filters" }, select("Period", state.days, [
				[7, "Last 7 days"],
				[14, "Last 14 days"],
				[30, "Last 30 days"]
			], (v) => set({ days: v })))),
			el("div", { class: "grid two" }, el("section", { class: "panel pad" }, el("h2", { text: "Reports per day" }), dayChart(data.per_day), el("details", {}, el("summary", { text: "Show as a table" }), table("Reports per day", ["Day", "Reports"], data.per_day.map((d) => [dayName(d.day), String(d.reports)])))), el("section", { class: "panel pad" }, el("h2", { text: "Reports by type" }), el("p", {
				class: "muted",
				text: "Choose a type to see its items"
			}), el("ul", { class: "hbars" }, ...types.map(({ key, name, n }) => el("li", {}, el("button", {
				type: "button",
				on: { click: () => openReview({
					category: key,
					status: ""
				}) }
			}, span(name), svg("svg", { "aria-hidden": "true" }, svg("rect", {
				width: `${n / most * 100}%`,
				height: 12,
				rx: 4
			})), el("b", { text: n })))))), el("section", { class: "panel" }, el("div", { class: "pad" }, el("h2", { text: "Rising now" }), el("p", {
				class: "muted",
				text: "3 or more reports in the last 3 days, and more than in the 3 days before"
			})), data.rising.length ? el("ul", { class: "list" }, ...data.rising.map((i) => el("li", {}, el("button", {
				type: "button",
				class: "row",
				on: { click: () => openReview({
					status: "",
					open: i.id
				}) }
			}, span(i.value, "value"), el("span", { class: "meta" }, span(`${plural(i.now, "report")}, was ${i.was}`), span(STATUS[i.status])))))) : el("p", {
				class: "pad muted",
				text: "Nothing is rising."
			})), el("section", { class: "panel pad" }, el("h2", { text: "All items by status" }), el("table", {}, el("tbody", {}, ...entries(STATUS).map(([key, name]) => el("tr", {}, el("th", {
				scope: "row",
				text: name
			}), el("td", { text: data.by_status[key] ?? 0 })))))))
		];
	}
	async function review() {
		const query = new URLSearchParams({
			order: state.order,
			search: state.search
		});
		if (state.status) query.set("status", state.status);
		if (state.category) query.set("category", state.category);
		const pages = await Promise.all(Array.from({ length: state.shown / PAGE }, (_, n) => api(`items?${query}&limit=${PAGE}&offset=${n * PAGE}`)));
		const { total, today } = pages[0] ?? {
			total: 0,
			today: ""
		};
		const items = pages.flatMap((p) => p.items);
		const open = state.open ?? (innerWidth >= 960 ? items[0]?.id : null);
		const item = open ? await api(`items/${open}`) : null;
		const found = await checkAll(item ? [...items, item] : items);
		const search = el("input", {
			type: "search",
			id: "search",
			maxlength: 200,
			value: state.search,
			on: { change: () => set({
				search: search.value.trim(),
				open: null,
				shown: PAGE
			}) }
		});
		return [el("div", { class: "head" }, el("div", {}, el("h1", { text: "Review" }), el("p", {
			class: "muted",
			text: `${plural(total, "item")}. The same item reported many times is shown once.`
		})), el("div", { class: "filters" }, select("Status", state.status, [["", "All"], ...entries(STATUS)], (v) => set({
			status: v,
			open: null,
			shown: PAGE
		})), select("Type", state.category, [["", "All types"], ...entries(CATEGORIES)], (v) => set({
			category: v,
			open: null,
			shown: PAGE
		})), select("Order", state.order, [
			["reports", "Most reported"],
			["oldest", "Longest wait"],
			["newest", "Newest"]
		], (v) => set({
			order: v,
			open: null,
			shown: PAGE
		})), el("label", { text: "Search" }, search))), el("div", { class: "grid review" }, el("section", {
			class: "panel",
			"aria-label": "Items"
		}, items.length ? el("ul", { class: "list" }, ...items.map((i) => el("li", {}, el("button", {
			type: "button",
			class: "row",
			"aria-current": i.id === open ? "true" : void 0,
			on: { click: async () => {
				await set({ open: i.id });
				document.getElementById("detail")?.focus();
			} }
		}, span(i.value, "value"), el("span", { class: "meta" }, span(plural(i.reports, "report")), span(CATEGORIES[i.category]), span(`last ${ago(daysSince(i.last_day, today))}`), warning(found.get(i.id)), span(STATUS[i.status], "tag")))))) : el("p", {
			class: "pad",
			text: "No items match. Change the filters above."
		}), total > items.length ? el("div", { class: "pad" }, act(`Show more (${total - items.length} left)`, () => set({ shown: state.shown + PAGE }))) : null), item ? detail(item, found.get(item.id) ?? []) : null)];
	}
	function detail(item, found) {
		const draft = drafts.get(item.id) ?? {
			reason: "",
			confidence: ""
		};
		drafts.set(item.id, draft);
		const note = el("textarea", {
			rows: 3,
			maxlength: 2e3,
			on: { input: () => {
				draft.reason = note.value;
			} }
		});
		note.value = draft.reason;
		const confidence = el("select", { on: { input: () => {
			draft.confidence = confidence.value;
		} } }, ...[
			["", "Choose"],
			["low", "Low"],
			["medium", "Medium"],
			["high", "High"]
		].map(([v, t]) => el("option", {
			value: v ?? "",
			text: t ?? ""
		})));
		confidence.value = draft.confidence;
		const problem = el("p", {
			class: "error",
			role: "alert"
		});
		const decide = (text, action, extra) => act(text, async () => {
			const reason = note.value.trim();
			const stop = (words, box) => {
				problem.textContent = words;
				box.focus();
			};
			if (reason.length < 3) return stop("Write why first. The reason goes into the activity log.", note);
			if (action === "approved" && !confidence.value) return stop("Choose how sure you are before you approve.", confidence);
			await api(`items/${item.id}/decisions`, {
				action,
				reason,
				confidence: action === "approved" ? confidence.value : null
			});
			drafts.delete(item.id);
			state.open = null;
			await draw();
			tell(`Item ${item.id}: ${STATUS[action]}`);
			$("main").focus();
		}, extra);
		const fact = (name, value) => el("div", {}, el("dt", { text: name }), el("dd", { text: value }));
		return el("section", {
			class: "panel detail",
			id: "detail",
			tabindex: -1,
			"aria-label": `Item ${item.id}`
		}, el("div", { class: "pad stack" }, el("h2", { text: `Item ${item.id}: ${KINDS[item.kind]}` }), el("p", {
			class: "value long",
			text: item.value
		}), el("p", {
			class: "muted",
			text: "Shown as text only. The server never opens it."
		})), el("div", { class: "pad" }, el("dl", { class: "facts" }, fact("Status", STATUS[item.status]), fact("Type", CATEGORIES[item.category]), fact("Reports", String(item.reports)), fact("First and last", `${dayName(item.first_day)} to ${dayName(item.last_day)}`), fact("Mostly from", APPS[item.source_app]), fact("Language", item.language === "km" ? "Khmer" : "English"))), el("div", { class: "pad stack" }, el("h3", { text: "What the checker found" }), ...found.length ? found.slice(0, 5).flatMap((f) => [el("p", {}, el("strong", { text: f.title }), f.about && f.about !== item.value ? `: ${f.about}` : null), el("ul", { class: "plain" }, ...f.reasons.map((r) => el("li", { text: r })))]) : [el("p", { text: "No common signs of a scam. This does not mean it is safe." })], found.length > 5 ? el("p", { text: `And ${found.length - 5} more links.` }) : null, el("p", {
			class: "muted",
			text: "This is the checker of the website. It can be wrong, so look yourself too."
		})), el("div", { class: "pad stack" }, el("h3", { text: "Your decision" }), el("label", { text: "Why, and what evidence did you see?" }, note), el("label", { text: "How sure are you? (needed to approve)" }, confidence), problem, el("div", { class: "buttons" }, decide("Approve", "approved", "main"), decide("Needs evidence", "evidence"), decide("Reject", "rejected"), item.status !== "waiting" ? decide("Send back to waiting", "waiting") : null), el("p", {
			class: "muted",
			text: "Approve does not publish anything. It only changes the status here."
		})), item.history.length ? el("div", { class: "pad stack" }, el("h3", { text: "History" }), el("ul", { class: "plain" }, ...item.history.map((h) => el("li", { text: `${timeName(h.decided_at)}, ${h.reviewer}: ${what(h)}. ${h.reason}` })))) : null);
	}
	const what = (d) => STATUS[d.action] + (d.confidence ? `, ${d.confidence} confidence` : "");
	async function activity() {
		const rows = (list) => list.map((d) => [
			timeName(d.decided_at),
			d.reviewer,
			what(d),
			`Item ${d.item_id}`,
			d.reason
		]);
		const log = await api(`decisions?limit=${PAGE}`);
		const box = el("div", { class: "panel" }, table("Activity log", [
			"When",
			"Who",
			"What",
			"Item",
			"Why"
		], rows(log)));
		let last = log.at(-1)?.id;
		const more = act("Show older", async () => {
			const older = await api(`decisions?limit=${PAGE}&before=${last}`);
			last = older.at(-1)?.id;
			box.querySelector("tbody")?.append(...rows(older).map((r) => el("tr", {}, ...r.map((t) => el("td", { text: t })))));
			more.hidden = older.length < PAGE;
		});
		more.hidden = log.length < PAGE;
		return [
			el("div", { class: "head" }, el("div", {}, el("h1", { text: "Activity log" }), el("p", {
				class: "muted",
				text: "Every decision, who made it and why. Nobody can edit or delete it here."
			}))),
			log.length ? box : el("p", {
				class: "panel pad",
				text: "No decisions yet."
			}),
			more
		];
	}
	const EVENTS = {
		login: "logged in",
		logout: "logged out",
		passkey_added: "added a passkey",
		code_made: "got a setup code on the server",
		added: "was added",
		reset: "was reset",
		turned_off: "was turned off",
		turned_on: "was turned on"
	};
	async function people(me) {
		const [team, log] = await Promise.all([api("reviewers"), api("account-log")]);
		const name = el("input", {
			required: true,
			maxlength: 80,
			autocomplete: "off",
			id: "name"
		});
		const role = el("select", { id: "role" }, el("option", {
			value: "reviewer",
			text: "Reviewer: can read and decide"
		}), el("option", {
			value: "owner",
			text: "Owner: can also manage people"
		}));
		const code = newCode ? el("div", {
			class: "note",
			id: "newcode"
		}, el("p", {}, "Setup code for ", el("strong", { text: newCode.name }), ". It works once, for 24 hours, and is shown only now:"), el("p", {}, el("code", { text: newCode.value }))) : null;
		const show = async (who, value) => {
			newCode = {
				name: who,
				value
			};
			await draw();
			document.getElementById("newcode")?.scrollIntoView({ block: "nearest" });
		};
		newCode = null;
		const actions = (p) => p.id === me.id ? "This is you" : el("span", { class: "buttons" }, p.active ? act(`Reset ${p.name}`, async () => show(p.name, (await api(`reviewers/${p.id}/reset`, {})).setup_code)) : null, act(`Turn ${p.active ? "off" : "on"} ${p.name}`, async () => {
			await api(`reviewers/${p.id}/active`, { active: !p.active });
			await draw();
		}));
		return [
			el("div", { class: "head" }, el("div", {}, el("h1", { text: "People" }), el("p", {
				class: "muted",
				text: "Reset is for a lost device. It removes the passkeys of that person and gives a new code."
			}))),
			code,
			el("div", { class: "panel" }, table("People", [
				"Name",
				"Role",
				"Passkeys",
				"Status",
				"Actions"
			], team.map((p) => [
				p.name,
				p.role === "owner" ? "Owner" : "Reviewer",
				String(p.passkeys),
				p.active ? "Active" : "Turned off",
				actions(p)
			]))),
			el("div", { class: "grid two gap" }, el("section", { class: "panel pad" }, el("h2", { text: "Account log" }), log.length ? el("ul", { class: "plain" }, ...log.map((l) => el("li", { text: `${timeName(l.at)}: ${l.name} ${EVENTS[l.event]}${l.by && l.by !== l.name ? ` by ${l.by}` : ""}` }))) : el("p", { text: "Nothing yet." })), el("section", { class: "panel pad" }, el("h2", { text: "Add a person" }), el("form", {
				id: "add",
				class: "stack",
				on: { submit: (e) => {
					e.preventDefault();
					run(async () => {
						const who = name.value.trim();
						await show(who, (await api("reviewers", {
							name: who,
							role: role.value
						})).setup_code);
					});
				} }
			}, el("label", { text: "Name" }, name), el("label", { text: "Role" }, role), el("button", {
				class: "button",
				text: "Add this person"
			}))))
		];
	}
	return {
		overview,
		review,
		activity,
		people
	};
}
// src/dashboard/app.ts
var me = null;
var turn = 0;
var KNOWN = "khti-device-is-set-up";
function showBox(login) {
	$("known-box").hidden = !login;
	$("setup-box").hidden = login;
}
function showLogin() {
	me = null;
	$("main").replaceChildren();
	document.body.classList.add("login");
	showBox(localStorage.getItem(KNOWN) !== null);
	$("login-box").hidden = false;
	$("nav").hidden = $("me").hidden = true;
}
async function run(action) {
	say();
	try {
		await action();
	} catch (error) {
		if (error instanceof ApiError && error.status === 401 && me) {
			showLogin();
			say("Your session ended. Log in again. What you typed is still there.");
		} else {
			if (!(error instanceof Error)) throw error;
			say(error.name === "NotAllowedError" ? $("known-box").hidden ? "The device setup was not finished. Your code still works, so try again." : "You are not logged in. Try again. If this device was never set up, choose \"Set it up with a code\"." : error.message);
		}
	}
}
async function load() {
	if (!me) return;
	hideTip();
	const mine = ++turn;
	const wanted = location.hash.slice(1);
	const known = wanted in views && Object.hasOwn(views, wanted) ? wanted : "overview";
	const name = known === "people" && me.role !== "owner" ? "overview" : known;
	const nodes = await views[name](me);
	const { total } = await api("items?status=waiting&limit=1");
	if (mine !== turn || !me) return;
	$("main").replaceChildren(...nodes.filter((node) => node !== null));
	$("nav-count").textContent = String(total);
	for (const link of document.querySelectorAll("nav a")) if (link.hash === `#${name}`) link.setAttribute("aria-current", "page");
	else link.removeAttribute("aria-current");
}
var draw = () => run(load);
var views = makeViews({
	draw,
	run
});
async function start() {
	try {
		me = await api("me");
	} catch (error) {
		showLogin();
		if (error instanceof ApiError && error.status === 401) return;
		throw error;
	}
	if (me.needs_login) localStorage.setItem(KNOWN, "1");
	document.body.classList.remove("login");
	$("login-box").hidden = true;
	$("nav").hidden = $("me").hidden = false;
	$("nav-people").hidden = me.role !== "owner";
	$("who").textContent = me.needs_login ? `${me.name} (${me.role})` : "No login. Only for made-up data on this computer.";
	$("logout").hidden = !me.needs_login;
	await load();
}
var code = $("code");
var on = (id, event, action) => $(id).addEventListener(event, (e) => {
	e.preventDefault();
	run(action);
});
function passkey(credential) {
	if (!(credential instanceof PublicKeyCredential)) throw new Error("The browser gave no passkey. Try again.");
	return credential;
}
on("login", "click", async () => {
	const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(await api("login/options", {}));
	await api("login", { credential: passkey(await navigator.credentials.get({ publicKey })).toJSON() });
	await start();
});
on("setup", "submit", async () => {
	const typed = code.value.trim();
	const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(await api("passkeys/options", { code: typed }));
	await api("passkeys", {
		code: typed,
		credential: passkey(await navigator.credentials.create({ publicKey })).toJSON()
	});
	code.value = "";
	await start();
});
on("to-login", "click", () => {
	showBox(true);
	$("login").focus();
});
on("to-setup", "click", () => {
	showBox(false);
	code.focus();
});
on("logout", "click", async () => {
	await api("logout", {});
	location.reload();
});
addEventListener("hashchange", async () => {
	await draw();
	scrollTo(0, 0);
});
addEventListener("keydown", (e) => {
	if (e.key === "Escape") hideTip();
});
if ("PublicKeyCredential" in window && "parseRequestOptionsFromJSON" in PublicKeyCredential) run(start);
else say("This browser is too old for passkeys. Update it, or use a newer one.");
