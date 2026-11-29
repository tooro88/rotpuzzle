javascript:(()=>{const VERSION='0.15';
/* cut-from */
const DEV_VERSION = true;
/* cut-to */
//
// このファイルは、固定ページから読み込まれるファイル(viewpuzzle.js)と
// bookmarkletとしてコピーされるファイル(rotpuzzle.bookmarklet.js)の両
// 方を兼ねる。bookmarkletのサイズには32kバイトの制限があるため、
// 以下のように内容を削除したものを用いる。
//   - 各行の // 以降の部分を削除する。
//   - /* cut-from */ から /* cut-to */ までの行を削除する。
// 次の機能が削除される。
//   - URLパラメータの読み書き
//   - 画像読み込み待ち
//   - 画像の縦横の向き切り換え、ズーム
//   - コメント

const DFLT_SHAPE = 6;
const DFLT_DIVISION = 6;
const DFLT_HAS_WALL = true;
const DFLT_WALL_W = 1; // px

const WALL_COL = "#555";
const COVER_COL = "#bbb";
const FLASH_COL = "white";
const HOVER_COL = "#ccc";
const JOIN_COL = "blue";
const JOIN_FLASH_COL = "#777";
const WARN_COL = "red";
const BTN_OPACITY = 0.7;
const WARN_OPACITY = 0.2;

const MOVE_T = 0.25;
const PIECE_FLASH_T = 1.0;
const BD_FLASH_T = 1.7;
const WALL_FLASH_T = 1.0;
const JOIN_FLASH_T = 1.5;
const PCS_T = 2.5;
const WARN_T = 1.5;

const SQUARE_MARGIN_RATIO = 0.05;
const HEX_MARGIN_RATIO = 0.02;
const OVLAP_PX = 1;
const WALL_FLASH_MULT = 2;
const TOUCH_FONT_SIZE = "24px";
const FONT_SIZE = "18px";
/* cut-from */
const ZOOM_RATE = 1.1;
const PAN_MARGIN = 50;
/* cut-to */

const MAX_PIECES = 9999;
const MAX_DIVISION = 99;
const ICON_SIZE = 70;
const CLICK_LIMIT = 4;

const MAX_Z = 2147483647;
const DRAG_Z = MAX_Z;
const BIG_Z  = MAX_Z - 10;
const WALL_FLASH_Z = MAX_Z - 5;
const PIECE_Z = 3;
const COVER_Z = 2;
const BD_WARN_Z = 1;
const squarePts = [ [-1, -1], [1, -1], [1, 1], [-1, 1] ];
const hexPts = [[0, -1], [1, -0.5], [1, 0.5], [0, 1], [-1, 0.5], [-1, -0.5]];
const squareDirs = [ [0, -1], [1, 0], [0, 1], [-1, 0] ];
const hexDirs = [[ 0.5, -1], [1, 0], [0.5, 1], [-0.5, 1], [-1, 0], [-0.5, -1]];
const ptrEvs = ("mousedown|mouseup|click|dblclick|pointercancel|"
		+ "contextmenu|pointerdown|pointerup").split("|");

class Puzzle {
constructor(img, cfg) {
	this.img = img;
	this.N = cfg.shape;
	this.division = cfg.division;
	this.raisedPieces = [];
	this.maxDivision = MAX_DIVISION;
	this.hasWall = !!cfg.hasWall;
	this.wallW = cfg.wallW;
	this.rotatingPiece = null;
	this.shuff = !!cfg.shuff;
/* cut-from */
	this.zoom = 1;
	this.orient = cfg.orient;
/* cut-to */
}
startUI(showPcs) {
	if (!this.img) throw "no image";
	this.lo = newLayout(this.N);
	if (!this.lo) throw `no such shape: ${this.N}`;
	this.docSz = docSz();
	this.lo.layout(this.img, this.division, this.orient);

	this.slots = [];
	for (const pos of this.lo.genPiecePositions()) {
		const idx = this.slots.length;
		const slot = { idx, pos, piece: null, visible: false,
			       nbors: [], };
		this.slots.push(slot);
		this.mkPiece(slot);
	}
	if (this.slots.length > MAX_PIECES)
		throw "too many pieces";

	this.mkRoot();
	const panel = this.mkUIPanel();
	this.alives = this.visibles(panel);
	for (const p of this.alives)
		p.slot.visible = true;
	this.lo.setAdj(this.slots);
	this.initWallClips();
	for (const p of this.alives)
		this.drawPiece(p);
	this.shuffle();
	this.hist = [];
/* cut-from */
	if (!this.shuff) {
		this.showAnswer();
		setUrlParam("shuff", 0);
	}
	setUrlParam("shape", this.N);
	setUrlParam("division", this.division);
	setUrlParam("hasWall", this.hasWall ? 1 : 0);
	setUrlParam("wallW", this.wallW);
	setUrlParam("orient", this.orient);
/* cut-to */
	if (showPcs)
		this.flashPcs();
	this.enableResize();
}
redraw() {
	this.closeUI();
	this.lo.layout(this.img, 0, this.orient);
	this.mkRoot();
	this.mkUIPanel();
	this.initWallClips();
	for (const p of this.alives) {
		this.drawPiece(p);
		this.setPieceSlot(p, p.slot); // re-calc p.x, p.y
		this.jumpPiece(p);
	}
	this.enableResize();
	centerNode(this.root);
}
mkRoot() {
	// root: パズル要素全ての祖先となるノード。autoFit無しの時に役
	// 割は無しで、rootの下に敷かれるだけ。autoFit有りの場合、
	// rotation対象。
	const lo = this.lo;
	const root = mkdiv(document.body, ...lo.viewPos, lo.viewW, lo.viewH, {
		userSelect: "none",
		// 古いiPadではuserSelectが効かない。
		"-webkit-user-select": "none",
	});
	const [ix, iy, iw, ih] = this.lo.imgPos(0, 0);
	const url = this.img.currentSrc;
	// bd: ピースが置かれるdiv。ピース外とピース除去後の正解画像を
	// 表示する。autoFit有りの場合、画像のnaturalサイズと等しい巨
	// 大サイズ。zoom対象。
	const bd = mkdiv(root, 0, 0, lo.bdW, lo.bdH, {
		backgroundImage: `url("${url}")`,
		backgroundSize: px(iw, ih),
		backgroundPosition: px(ix, iy),
		zIndex: BIG_Z,
		display: "block",
	});
	root.className = "rotpuzzle-root";
	ignoreEvs(bd, ptrEvs);
	hook(bd, "pointerout", e => {
		if (e.relatedTarget === this.bd)
			// 盤のマージンまたは正解済みスロットに入った。
			// 次のenterで前回フラッシュしたグループに入っ
			// てもフラッシュさせる。
			this.flashedGrp = null;
	});
	this.root = root;
	this.bd = bd;
/* cut-from */
	if (this.lo.autoFit) {
		this.setupZoom();
		return;
	}
/* cut-to */
}
/* cut-from */
setupZoom() {
	this.autoFit = this.lo.autoFit;
	this.img.parentNode.insertBefore(this.root, this.img);
	this.zoom = this.lo.minZoom;
	this.zoomLv = 0;
	addStyle(this.root, {
		overflow: "hidden",
		position: "relative",
		backgroundColor: COVER_COL,
		margin: null,
		transform: null
	});
	document.body.style.overflowAnchor = "none";
	addStyle(this.bd, {
		zoom: this.zoom,
	});
	if (this.orient) {
		const exH = (this.lo.rotH - this.lo.rotW) / 2;
		const margin = exH > 0 ? [0, exH] : [-exH, 0];
		const x = exH < 0 ? px(-exH) : "0px";
		addStyle(this.root, {
			width: px(this.lo.rotW),
			height: px(this.lo.rotH),
			margin: px(...margin),
			transform: `rotate(90deg) translateY(${x})`
		});
	}
	this.img.style.display = "none";
	hook(this.bd, "wheel", e => this.onWheel(e), {passive: false});
	hook(this.bd, "pointermove", e => this.onMove(e));
	hook(this.root, "pointermove", e => this.onMove(e));
	[this.bdX, this.bdY] = this.bdPos();
	this.calcPan();
	this.jumpBd();
}
/* cut-to */
showAnswer() {
	// 回転連打で正解位置を通り過ぎてしまうのを防ぐため、最後に回
	// 転したピースが正解位置にあると、それ以上動かせない。それを
	// キャンセル。
	this.rotatingPiece = null;
	for (const p of this.alives) {
		this.setPieceSlot(p, p.okSlot);
		p.rot = 0;
		p.rotated = false;
		this.jumpPiece(p);
	}
	this.initGrps();
	// \u{1F500}: TWISTED RIGHTWARDS ARROWS
	this.hintBtn.textContent = "\u{1F500}";
}
shuffle() {
	const slots = this.alives.map(p => p.okSlot);
	const order = derange(this.alives.length);
	this.alives.forEach((p, i) => {
		const slot = slots[order[i]];
		this.setPieceSlot(p, slot);
		p.rot = Math.floor(Math.random() * this.N);
		p.rotated = false;
		this.jumpPiece(p);
	});
	if (this.alives.length === 1 && this.isOk(this.alives[0])) {
		const p = this.alives[0];
		p.rot = Math.floor(Math.random() * (this.N - 1)) + 1;
		this.jumpPiece(p);
	}
	this.initGrps();
	this.hintBtn.textContent = "?";
}
initGrps() {
	for (const p of this.alives)
		this.setGrp(new Set([p]));
}
mkPiece(slot) {
	const p = {
		okSlot: slot,
		okNbors: [],
		rotation: 0,
		alive: true,
		rotated: false,
		el: null,
		cover: null,
		inner: null,
	};
	// Can't call setGrp() here. It calls drawWall() who requires nodes.
	p.grp = new Set([p]);
	this.setPieceSlot(p, slot);
	return p;
}
drawPiece(p) {
	p.el?.remove();
	p.cover?.remove();
	[p.el, p.cover] = this.mkPieceNode(p);
	this.drawWall(p);
	Object.assign(p.cover.style, {
		background: COVER_COL,
		zIndex: COVER_Z,
	});
	Object.assign(p.el.style, {
		cursor: "grab",
		zIndex: PIECE_Z,
	});
	hook(p.el, "touchmove", e => {
		if (e.touches.length >= 2) {
			this.dblTouch = true;
			return;
		}
		e.preventDefault();
		e.stopPropagation();
	});
	hook(p.el, "pointerdown", e => this.beginDrag(p, e));
	hook(p.el, "transitionend", e => this.onTransitionEnd(p, e));
	hook(p.el, "mouseenter", e => this.onEnter(p));
	p.cover.dataset.slotIdx = p.okSlot.idx;
}
drawWall(p) {
	p.el.replaceChildren();
	if (!this.hasWall) return;
	for (let i = 0; i < this.N; ++i) {
		const dir = mod(i + p.rot, this.N);
		if (needWall(p, dir))
			this.addWall(p.el, i, WALL_COL);
	}
}
addWall(el, dir, col, mult=1) {
	const w = OVLAP_PX + this.wallW * mult / this.lo.minZoom;
	const path = this.getWallClips(w)[dir];
	const div = mkdiv(el, 0, 0, el.style.width, el.style.height, {
		backgroundColor: col,
		clipPath: `polygon(${path})`,
		pointerEvents: "none",
	});
}
initWallClips() {
	this.wallClips = new Map();
}
getWallClips(w) {
	if (!this.wallClips.has(w))
		this.wallClips.set(w, this.mkWallClips(w));
	return this.wallClips.get(w);
}
mkWallClips(ww) {
	return [...Array(this.N).keys()].map(i => this.mkWallClip(i, ww));
}
mkWallClip(dir, ww) {
	const next = mod(dir + 1, this.N);
	const pts = [
		this.lo.wallPts(dir,  false, false, ww),
		this.lo.wallPts(next, false, false, ww),
		this.lo.wallPts(next, true,  false, ww),
		this.lo.wallPts(dir,  false, true,  ww)
	];
	return toPath(pts);
}
setGrp(grp) {
	for (const p of grp)
		p.grp = grp;
	for (const p of grp)
		this.drawWall(p);
}
setPieceSlot(p, slot) {
	p.slot = slot;
	slot.piece = p;
	this.lo.setPiecePos(p, slot.pos);
}
mkPieceNode(p) {
	const [x, y] = this.okPos(p);
	const url = this.img.currentSrc;
	const sz = this.lo.pieceSz();
	const [ix, iy, iw, ih] = this.lo.imgPos(x, y);
	const el    = this.lo.mkPieceShape(this.bd, x, y, sz);
	const cover = this.lo.mkPieceShape(this.bd, x, y, sz);
	Object.assign(el.style, {
		backgroundImage: `url("${url}")`,
		backgroundSize: px(iw, ih),
		backgroundPosition: px(ix, iy),
	});
	return [el, cover];
}
okPos(p) {
	const dummy = {};
	this.lo.setPiecePos(dummy, p.okSlot.pos);
	return [dummy.x, dummy.y];
}
// x, yはbd内座標。autoFitありの場合は画像のnaturalサイズの矩形領域。
findSlotBd(x, y) {
	const r = getBBox(this.root);
/* cut-from */
	if (this.autoFit) {
		x = (x + this.bdX) * this.zoom;
		y = (y + this.bdY) * this.zoom;
	}
/* cut-to */
	let sx = x + r.left;
	let sy = y + r.top;
/* cut-from */
	if (this.orient) {
		sx = this.lo.viewW - y + r.left
		sy = x + r.top;
	}
/* cut-to */
	return this.findSlotScr(sx, sy);
}
findSlotScr(x, y) {
	for (const el of document.elementsFromPoint(x, y)) {
		if (el === this.bd) break;
		if (!("slotIdx" in el.dataset)) continue;
		const idx = Number(el.dataset.slotIdx);
		return this.slots[idx];
	}
	return null;
}
onTransitionEnd(p, ev) {
	this.chkOk(p);
}
onEnter(p) {
	// 同じグループ内のピースの境界をまたいだときにフラッシュが発
	// 生しないようにするためのチェック。
	if (this.flashedGrp === p.grp) return;
	this.flashedGrp = p.grp;
	this.flashWall(p.grp, HOVER_COL);
}
beginDrag(p, e) {
	if (this.rotatingPiece === p && this.isOk(p))
		// 回転連打でも正解判定が出るようにしたい。このまま進
		// むと回転transitionがキャンセルされてchkOk()が呼ばれ
		// ない。かと言ってこの場でchkOk()を呼ぶとアニメーショ
		// ンなしで見た目に不思然。
		return;
	if (![0, 2].includes(e.button)) return;
	e.preventDefault();
	e.stopPropagation();
	p.el.setPointerCapture(e.pointerId);
	// ユーザーが操作したグループ。どかされて動いたピースが移動先
	// でまぐれで連結しないための判定用。
	this.curGrp = new Set();
	// ドラッグ/回転の失敗理由。現状"bd"のみ。
	this.failFor = null;
	// 現在いるslot。同じslotでmoveGrpを2回呼ばないため。
	let curSlot = null;
	// 2本指操作を検出したかどうか。
	this.dblTouch = false;
	const [begX, begY] = this.tr(e.clientX, e.clientY);
	const [begCx, begCy] = [p.cx, p.cy];
/* cut-from */
	let begXinBd;
	let begYinBd;
	if (this.autoFit) {
		begXinBd = begX / this.zoom - this.bdX;
		begYinBd = begY / this.zoom - this.bdY;
	}
/* cut-to */
	let moved = false;
	this.lowerPieces();
	const grp = p.grp;
	for (const pp of grp) {
		pp.el.style.zIndex = DRAG_Z;
		pp.el.style.transition = `transform ${MOVE_T}s ease`;
		pp.begX = pp.x;
		pp.begY = pp.y;
	}
	p.el.style.cursor = "grabbing";

	const move = e => {
		const [ex, ey] = this.tr(e.clientX, e.clientY);
		let dx = ex - begX;
		let dy = ey - begY;
		const dd = Math.abs(dx) + Math.abs(dy);
/* cut-from */
		if (this.autoFit) {
			this.onMove(e);
			const XinBd = ex / this.zoom - this.bdX;
			const YinBd = ey / this.zoom - this.bdY;
			dx = XinBd - begXinBd;
			dy = YinBd - begYinBd;
		}
/* cut-to */
		for (const p of grp) {
			p.el.style.left = px(p.begX + dx);
			p.el.style.top  = px(p.begY + dy);
		}
		if (!moved && dd <= CLICK_LIMIT)
			return;

		moved = true;
		this.rotatingPiece = null;
		const [cx, cy] = [begCx + dx, begCy + dy];
		const slot = this.findSlotBd(cx, cy);
		if (!slot) return this.failBd();
		if (slot.piece === p) return this.failSelf();
		if (slot === curSlot) return;
		curSlot = slot;
		this.moveGrp(p, slot);
	};

	const end = e => {
		p.el.releasePointerCapture(e.pointerId);
		unhook(p.el, "pointermove", move);
		unhook(p.el, "pointerup", end);
		unhook(p.el, "pointercancel", end);
		p.el.style.cursor = "grab";
		// grpはsplitされるかもしれないので、コピーをcurGrpとする。
		this.curGrp = new Set(grp);
		this.raisePieces(grp);
		if (!moved && !this.dblTouch) {
			this.rotatePiece(p, e.button === 2 ? 1 : -1);
			this.chkFail();
			return;
		}
		this.chkFail();
		const slot = this.findSlotScr(e.clientX, e.clientY);
		// ドラッグ中のピースがどいた後マウスを動かすと
		// mouseenterが発生する。そのタイミングでピースをフラッ
		// シュするのは、ピース境界をまたいだわけではないので
		// 不自然。すでにフラッシュ済み扱いにして回避。
		this.flashedGrp = slot?.piece?.grp;
		for (const pp of grp)
			this.animatePiece(pp);
	};

	hook(p.el, "pointermove", move);
	hook(p.el, "pointerup", end);
	hook(p.el, "pointercancel", end);
}
lowerPieces() {
	for (const p of this.raisedPieces)
		p.el.style.zIndex = PIECE_Z;
	this.raisedPieces = [];
}
raisePieces(pieces) {
	this.lowerPieces();
	let z = BIG_Z - 1;
	for (const p of pieces) {
		p.el.style.zIndex = z--;
		this.raisedPieces.push(p);
	}
}
rotatePiece(p, dir) {
	if (p.grp.size > 1) {
		if (this.moveGrp(p, p.slot, dir))
			return;
		this.splitGrp(p);
	}
	this.rotatingPiece = p;
	p.rot += dir;
	p.rotated = true;
	this.animatePiece(p);
}
moveGrp(p, slot, rotDir=0) {
	for (const pp of p.grp)
		pp.visited = false;
	const backwards = new Map();
	const victims = [];
	if (!this.moveDFS(p, slot, p.grp, backwards, victims, rotDir))
		return false;
	this.failFor = null;
	if (!rotDir)
		this.raisePieces(victims);
	for (const pp of p.grp)
		pp.visited = false;
	for (const v of victims) {
		v.visited = false;
		this.shiftSlot(v, backwards);
		this.randomRotate(v);
		this.animatePiece(v);
	}
	for (const pp of p.grp)
		this.shiftSlot(pp, backwards);
	if (rotDir) {
		for (const pp of p.grp) {
			pp.rot += rotDir;
			pp.rotated = true;
			this.animatePiece(pp);
		}
	}
	return true;
}
moveDFS(p, slot, grp, backwards, victims, rotDir) {
	if (!slot) return this.failBd();
	if (p.visited) return true;
	p.visited = true;
	const pp = slot.piece;
	if (!pp.alive) return this.failBd();
	backwards.set(slot, p.slot);
	if (grp !== pp.grp) {
		if (pp.grp.size > 1) return this.failGrp(pp.grp, rotDir);
		victims.push(pp)
	}
	for (let dir = 0; dir < this.N; ++dir) {
		const np = adjPiece(p, dir);
		if (grp !== np?.grp) continue;
		const ns = slot.nbors[mod(dir + rotDir, this.N)];
		if (!this.moveDFS(np, ns, grp, backwards, victims, rotDir))
			return false;
	}
	return true;
}
shiftSlot(p, backwards) {
	if (p.visited) return;
	p.visited = true;
	let slot = p.slot;
	while (true) {
		const prevSlot = backwards.get(slot);
		if (!prevSlot) break;
		const pp = prevSlot.piece;
		if (pp.visited) break;
		pp.visited = true;
		this.setPieceSlot(pp, slot);
		slot = prevSlot;
	}
	this.setPieceSlot(p, slot);
}
randomRotate(p) {
	if (p.rotated && !this.isOk(p))
		return;
	const dir = Math.random() < 0.5 ? -1 : 1;
	p.rot += dir;
	if (this.isOk(p))
		p.rot -= dir * 2;
	p.rotated = false;
}
isAlive(p) {
	return p.alive;
}
chkOk(p) {
	if (!this.isOk(p)) {
		this.chkJoin(p);
		return;
	}
	if (!this.isAlive(p)) return;
	flashNode(p.el, this.bd);
	this.addHist(p);
	this.clearPiece(p);
	let cb = () => this.closeUI();
/* cut-from */
	cb = null;
/* cut-to */
	if (this.alives.length === 0)
		flashNode(this.bd, this.bd,
			  { t: BD_FLASH_T, cb });
}
chkJoin(p) {
	// どかされたピースのtransitionendで来た場合は連結判定をしない。
	// この場合grpの比較に===は使えない。curGrpの設定後に回転での
	// splitが起き得るので。
	if (!this.curGrp.has(p)) return;
	const nps = this.findOkNbors(p);
	if (nps.length === 0) return;
	// join後のgrpは新Setにする。undo可否のチェック時、grpの内容が
	// 不変であることを仮定している。
	const grp = new Set(p.grp);
	const ogrps = new Set([p.grp]);
	for (const np of nps)
		ogrps.add(np.grp);
	for (const np of nps) {
		for (const nnp of np.grp)
			grp.add(nnp);
	}
	this.setGrp(grp);
	this.addHist([grp, ...ogrps]);
	this.joinFlash(grp);
}
splitGrp(p) {
	const grp = p.grp;
	grp.delete(p);
	this.setGrp(new Set([p]));
	for (const pp of grp)
		pp.visited = false;
	const newGrps = [];
	for (let dir = 0; dir < this.N; ++dir) {
		// split後のgrpは新Setにする。undo可否のチェック時、
		// grpの内容が不変であることを仮定している。
		const newGrp = new Set();
		this.splitDFS(adjPiece(p, dir), grp, newGrp);
		this.setGrp(newGrp);
		newGrps.push(newGrp);
	}
	for (const ng of newGrps) {
		if (ng.size > 0)
			this.flashWall(grp, JOIN_COL);
	}
}
splitDFS(p, grp, newGrp) {
	if (!p || p.visited) return;
	p.visited = true;
	if (grp !== p.grp) return;
	newGrp.add(p);
	for (let dir = 0; dir < this.N; ++dir)
		this.splitDFS(adjPiece(p, dir), grp, newGrp);
}
warnBd() {
	const cs = getCS(this.bd);
	const el = mkdiv(this.bd, 0, 0, cs.width, cs.height, {
		backgroundColor: WARN_COL,
		zIndex: BD_WARN_Z,
		opacity: WARN_OPACITY,
	});
	kickFlash(el, WARN_T);
	return false;
}
failBd() {
	this.failFor = "bd";
	return false;
}
failSelf() {
	this.failFor = null;
	return false;
}
chkFail() {
	if (this.failFor === "bd")
		this.warnBd();
}
failGrp(grp, isRot) {
	// 連結ピースに重なったときはすぐにハイライトする。
	this.failFor = "grp"; // 現状は"bd"をキャンセルする意味のみ。
	this.flashWall(grp, WARN_COL);
	if (isRot)
		for (const p of grp)
			flashNode(p.el, this.bd,
				  { col: WARN_COL,
				    t: WARN_T,
				    begOpacity: WARN_OPACITY });
	return false;
}
joinFlash(grp) {
	this.flashWall(grp, JOIN_COL);
	for (const p of grp)
		flashNode(p.el, this.bd,
			  { col: JOIN_FLASH_COL, t: JOIN_FLASH_T });
}
flashWall(grp, col, t=WALL_FLASH_T) {
	for (const p of grp)
		this.flashWall1(p, col, t);
}
flashWall1(p, col, t, allWall) {
	const s = p.el.style;
	const div = mkdiv(this.bd, s.left, s.top, s.width, s.height, {
		pointerEvents: "none",
		zIndex: WALL_FLASH_Z,
	});
	for (let dir = 0; dir < this.N; ++dir) {
		if (allWall || needWall(p, dir))
			this.addWall(div, dir, col, WALL_FLASH_MULT);
	}
	kickFlash(div, t);
}
findOkNbors(p) {
	const N = this.N;
	const ans = [];
	for (let i = 0; i < N; ++i) {
		const np = adjPiece(p, i);
		if (!np?.alive) continue;
		if (p.grp === np.grp) continue;
		const cp = p.okNbors[mod(i - p.rot, N)];
		if (np === cp && mod(np.rot, N) === mod(p.rot, N))
			ans.push(np);
	}
	return ans;
}
addHist(p) {
	this.hist.push(p);
	this.undoBtn.disabled = false;
}
undo() {
	while (this.hist.length && !this.tryUndo())
		;
	this.undoBtn.disabled = this.hist.length === 0;
}
tryUndo() {
	const pOrGrps = this.hist.pop();
	if (pOrGrps instanceof Array)
		return this.undoJoin(pOrGrps);
	this.undoPiece(pOrGrps);
	return true;
}
undoPiece(p) {
	// 回転連打で正解位置を通り過ぎてしまうのを防ぐため、最後に回
	// 転したピースが正解位置にあると、それ以上動かせない。それを
	// キャンセル。
	this.rotatingPiece = null;
	this.drawPiece(p);
	p.alive = true;
	this.alives.push(p);
	p.rot = 0;
	p.rotated = false;
	this.drawWall(p);
	flashNode(p.el, this.bd);
}
undoJoin(grps) {
	const join = grps.shift();
	if (!isGrpAlive(join)) return false;
	for (const g of grps)
		this.setGrp(g);
	for (const g of grps)
		this.joinFlash(g);
	return true;
}
clearPiece(p) {
	this.ungroup(p);
	p.el.remove();
	p.cover.remove();
	p.alive = false;
	this.alives = this.alives.filter(pp => pp !== p);
}
ungroup(p) {
	for (const pp of p.grp)
		this.setGrp(new Set([pp]));
}
tr(x, y) {
	const r = getBBox(this.root);
	const [rx, ry] = [x - r.left, y - r.top];
/* cut-from */
	if (this.orient) {
		return [ry, this.lo.viewW - rx];
	}
/* cut-to */
	return [rx, ry];
}
trRect(r) {
/* cut-from */
	if (mod(this.orient, 2) === 1) {
		const [x, y] = this.tr(r.right, r.top);
		return new DOMRect(x, y, r.height, r.width);
	}
/* cut-to */
	return new DOMRect(...this.tr(r.left, r.top), r.width, r.height);
}
visibles(node) {
	const r = this.trRect(getBBox(node));
	const pieces = this.slots.map(s => s.piece);
	return pieces.filter(p => {
		return p.cx < r.left || r.right  < p.cx
			|| p.cy < r.top  || r.bottom < p.cy;
	});
}
jumpPiece(p) {
	this.animatePiece(p, true);
}
animatePiece(p, jump) {
	const t = MOVE_T;
	p.el.style.transition = jump ? "none"
		: `transform ${t}s ease, left ${t}s ease, top ${t}s ease`;
	const deg = p.rot * 360 / this.N;
	p.el.style.transform = `rotate(${deg}deg)`;
	p.el.style.left = px(p.x);
	p.el.style.top  = px(p.y);
}
isOk(p) {
	return p.slot === p.okSlot &&
		mod(p.rot, this.N) === 0;
}
mkUIPanel() {
	const panel = mkdiv(this.root, null, 0, null, null, {
		right: 0,
		display: "flex",
		flexDirection: "row",
		pointerEvents: "none", // ボタン間のピースを操作できるよう。
		zIndex: BIG_Z,
		opacity: BTN_OPACITY,
	});
	panel.className = "rotpuzzle-ui";
	const btn = (text, handler, spc) => mkBtn(panel, text, handler, spc);
	const [shape, btnText] = this.lo.getOtherPuzzle();

	this.undoBtn = btn("↶", () => this.undo());
	const wallBtn = btn("◌", null, "1em");
/* cut-from */
	// \u{1F504}: ANTICLOCKWISE DOWNWARDS AND
	//            UPWARDS OPEN CIRCLE ARROWS
	if (this.autoFit)
		btn("\u{1F504}", e => this.chgOrient(e));
/* cut-to */
	this.hintBtn = btn("?", null,  "1em");
	const decBtn = btn("-", () => this.chgDivision(-1));
	const incBtn = btn("+", () => this.chgDivision(1));
	btn(btnText, () => this.chgShape(shape));
	btn("X", () => this.closeUI());

	longPress(this.hintBtn, () => this.hint(), () => this.flashVer());
	longPress(wallBtn, () => this.toggleWall(), () => this.askWall());
	decBtn.disabled = this.division <= 1;
	incBtn.disabled = this.division >= this.maxDivision;
	this.undoBtn.disabled = true;
	return panel;
}
toggleWall() {
	this.hasWall = !this.hasWall;
/* cut-from */
	setUrlParam("hasWall", this.hasWall ? 1 : 0);
/* cut-to */
	this.drawWallAll();
}
askWall() {
	const w = Number(prompt("Border width?")); // NaN when invalid
	if (w > 0) this.wallW = w;
/* cut-from */
	setUrlParam("wallW", this.wallW);
/* cut-to */
	this.drawWallAll();
}
drawWallAll() {
	for (const p of this.alives)
		this.drawWall(p);
}
hint() {
	if (this.hintBtn.textContent === "?")
		this.showAnswer();
	else
		this.shuffle();
	this.flashPcs();
}
chgShape(shape) {
	this.closeUI();
	const cfg = newCfg({
		division: this.division,
		hasWall: this.hasWall,
		shape });
	runPuzzle(this.img, cfg);
}
chgDivision(delta) {
	const division = this.division;
	if (division + delta < 1) return;
	this.division += delta;
	this.closeUI();
	try {
		this.startUI(true);
	} catch (e) {
		if (typeof e !== "string") throw e;
		this.division = division;
		this.maxDivision = division;
		this.startUI(true);
	}
}
/* cut-from */
bdPos() {
	const z = this.zoom;
	return [(this.lo.rotW / z - this.lo.bdW) / 2,
		(this.lo.rotH / z - this.lo.bdH) / 2];
}
onWheel(e) {
	e.preventDefault();
	const oz = this.zoom;
	const delta = e.deltaY < 0 ? +1 : -1;
	this.zoomLv = max(0, this.zoomLv + delta);
	this.zoom = this.lo.minZoom * ZOOM_RATE ** this.zoomLv;
	this.calcPan();
	this.onMove(e);
	this.jumpBd();
}
calcPan() {
	if (this.zoomLv === 0) {
		this.panSpeed = this.maxPanX = this.maxPanY = 0;
	} else if (this.lo.bdH * this.lo.rotW > this.lo.bdW * this.lo.rotH) {
		// 画像が画面より縦長。枠サイズを画像の縦幅に合わせる。
		// scSz: 画面内のパン領域の幅。
		const scSz = this.lo.rotH - PAN_MARGIN * 2;
		const panSz = this.lo.bdH - scSz / this.zoom;
		this.panSpeed = panSz / scSz;
		this.maxPanY = scSz / 2;
		this.maxPanX = this.maxPanY * this.lo.bdW / this.lo.bdH
	} else {
		// 画像が画面より横長。枠サイズを画像の横幅に合わせる。
		const scSz = this.lo.rotW - PAN_MARGIN * 2;
		const panSz = this.lo.bdW - scSz / this.zoom;
		this.panSpeed = panSz / scSz;
		this.maxPanX = scSz / 2;
		this.maxPanY = this.maxPanX * this.lo.bdH / this.lo.bdW
	}
}
onMove(e) { // root内マウス位置に応じてbdをパンさせる。
	const [ex, ey] = this.tr(e.clientX, e.clientY);
	let [dx, dy] = [this.lo.rotW / 2 - ex, this.lo.rotH / 2 - ey];
	dx = clamp(dx, -this.maxPanX, this.maxPanX);
	dy = clamp(dy, -this.maxPanY, this.maxPanY);
	const sp = this.panSpeed;
	const [cx, cy] = this.bdPos();
	this.bdX = cx + sp * dx;
	this.bdY = cy + sp * dy;
	this.jumpBd();
}
jumpBd() {
	this.animateBd(true);
}
animateBd(jump) {
	const t = MOVE_T;
	addStyle(this.bd, {
		left: px(this.bdX),
		top: px(this.bdY),
		zoom: this.zoom,
		transition: jump ? "none" : `left ${t}s ease, top ${t}s ease`
	});
}
chgOrient(e) {
	e.stopPropagation();
	this.orient = 1- this.orient;
	this.redraw();
	setUrlParam("orient", this.orient);
}
/* cut-to */
flashPcs() {
	const pcs = this.alives.length;
	this.flashText(`${pcs} pcs`);
}
flashVer() {
	this.flashText("ver: " + VERSION);
}
flashText(text, t=PCS_T) {
	const vr = getBBox(this.root);
	const [w, h] = [vr.width * 2/3, vr.height * 2/3];
	const div = mkText(text, w, h, "white");
	div.style.zIndex = MAX_Z;
	div.style.pointerEvents = "none";
	this.root.appendChild(div);
	kickFlash(div, t);
}
enableResize() {
	this.resizeFun = e => this.onResize(e);
	this.resizeTimer = null;
	hook(window, "resize", this.resizeFun);
}
onResize(e) {
	clearTimeout(this.resizeTimer);
	this.resizeTimer = setTimeout(() => {
		const [ow, oh] = this.docSz;
		const [w, h] = docSz();
		if (w === ow && h === oh) return;
		this.redraw();
        }, 200);
}
disableResize() {
	unhook(window, "resize", this.resizeFun);
	clearTimeout(this.resizeTimer);
	this.resizeTimer = null;
}
closeUI() {
	this.disableResize();
	this.root.remove();
/* cut-from */
	if (this.autoFit)
		this.img.style.display = "block";
	clearDbg();
/* cut-to */
}
}
const newLayout = n => {
	if (n === 4) return new Square();
	if (n === 6) return new Hex();
	return null;
};
class Layout {
// 盤のサイズとピースのサイズを決める。division == 0の場合は、前回の分
// 割数(this.cols, this.rows)を維持する。
layout(img, division, orient) {
/* cut-from */
	if (img.classList.contains("rotpuzzle-autofit"))
		this.loFittableBoard(img, orient);
	else
/* cut-to */
		this.loBoard(img);
	if (this.bdW <= 0 || this.bdH <= 0) throw "image too small";
	this.loPcs(this.bdW, this.bdH, division);
}
loBoard(img) {
	const geom = imgGeom(img);
	let vr = geom.viewBox;
	// bookmarkletは、見えている画像に対して実行するので、見えてい
	// る範囲だけをパズル領域とする。そうでない場合は(専用にサイズ
	// を調整した画像と仮定して)画像全体をパズル領域とする。(そも
	// そもページロード時にこの関数が実行されるので、画面に画像が
	// 見えているとも限らない。)
	if (!img.classList.contains("rotpuzzle-target"))
		vr = clip(scrBox(), vr);
	this.viewPos = [vr.left + window.scrollX, vr.top + window.scrollY];
	this.bdW = this.viewW = vr.width;
	this.bdH = this.viewH = vr.height;
	this.imgSz = [geom.imgBox.width, geom.imgBox.height];
	this.imgOffset = [geom.imgBox.left - vr.left,
			  geom.imgBox.top  - vr.top];
	this.minZoom = 1;
}
/* cut-from */
loFittableBoard(img, orient) {
	this.autoFit = true;
	// viewW, viewH: 画面上の盤面サイズ。盤面回転状態に依存せず、W
	// が常に画面x方向。
	//
	// imgのmaxWidth, maxHeight(95vw, 95vhのような値を想定)を評価
	// してpx値に直したもの。PC画面でzoomして見るときに画面を無駄
	// なく使えるよう、アスペクト比をimgに合わることはせず、画面いっ
	// ぱいの領域を取る。
        //
        // rotW, rotH: 盤面回転状態を加味したviewX, viewH。90度回転時
        // は入れ替わる。
	this.viewW = this.rotW = toPx(img.style.maxWidth);
	this.viewH = this.rotH = toPx(img.style.maxHeight);
	const [nw, nh] = [img.naturalWidth, img.naturalHeight];
	this.imgOffset = [0, 0];
	this.imgSz = [nw, nh];
	this.viewPos = [0, 0];
	this.bdW = nw;
	this.bdH = nh;
	if (orient)
		[this.rotW, this.rotH] = [this.rotH, this.rotW];
	this.minZoom = min(this.rotW / nw, this.rotH / nh);
}
/* cut-to */
// w×hの盤面の短辺がdivision個になるようピースサイズを決める。
loPcs(w, h, division) {
	const m = min(w, h) * this.marginRatio();
	const [maxW, maxH] = [w - m * 2, h - m * 2];
	if (division) {
		this.layoutShape(maxW, maxH, division);
		if (this.sz < 10) throw "image too small";
	} else {
		this.resize(maxW, maxH);
	}
	this.areaX = (w - this.areaW) / 2;
	this.areaY = (h - this.areaH) / 2;
}
imgPos(x, y) {
	const [ix, iy] = this.imgOffset;
	return [ix - x, iy - y, ...this.imgSz];
}
setPiecePos(p, pos) {
	const [col, row] = pos;
	const x = this.areaX + col * this.sz;
	const y  = this.areaY + row * this.vStep;
	p.x  = x - OVLAP_PX;
	p.y  = y - OVLAP_PX * this.vRatio;
	p.cx = x + this.sz / 2;
	p.cy = y + this.sz * this.vRatio / 2;
}
wallPts(vertex, hasL, hasR, wallW) {
	const sz = this.sz + OVLAP_PX * 2;
	const w = sz / 2;
	const h = sz * this.vRatio / 2;
	const bw = wallW;
	const bh = wallW * this.vRatio;
	const pts = this.shapePts();
	let [x, y] = pts[vertex];
	const [lx, ly] = pts[mod(vertex - 1, this.N)];
	const [rx, ry] = pts[mod(vertex + 1, this.N)];
	const k = this.edgeVecCoeff();
	const [dlx, dly] = [(lx - x) * k, (ly - y) * k];
	const [drx, dry] = [(rx - x) * k, (ry - y) * k];
	x *= w;
	y *= h;
	if (hasL) {
		x += drx * bw;
		y += dry * bh;
	}
	if (hasR) {
		x += dlx * bw;
		y += dly * bh;
	}
	return [x + w, y + h];
}
setAdj(slots) {
	const pos2slot = new Map;
	for (const slot of slots)
		pos2slot.set(JSON.stringify(slot.pos), slot);
	for (const slot of slots) {
		const p = slot.piece;
		const [col, row] = slot.pos;
		for (let dir = 0; dir < this.N; ++dir) {
			const [dcol, drow] = this.dirToDelta(dir);
			const npos = [col + dcol, row + drow];
			const s = pos2slot.get(JSON.stringify(npos));
			slot.nbors[dir] = s?.visible ? s : null;
			p.okNbors[dir] = s?.visible ? s.piece : null;
		}
	}
}
pieceSz() { return this.sz + OVLAP_PX * 2; };
};
class Square extends Layout {
constructor() { super(); this.N = 4; }
layoutShape(w, h, division) {
	const short = min(w, h);
	const long  = max(w, h);
	const sz = short / division;
	const longCount = Math.floor(long / sz);
	const areaShort = sz * division;
	const areaLong = sz * longCount;
	if (w >= h) {
		this.areaW = areaLong;
		this.areaH = areaShort;
		this.rows = division;
		this.cols = longCount;
	} else {
		this.areaW = areaShort;
		this.areaH = areaLong;
		this.rows = longCount;
		this.cols = division;
	}
	this.sz = sz;
	this.vRatio = 1;
	this.vStep = sz;
}
resize(w, h) {
	const sz = min(w / this.cols, h / this.rows);
	this.areaW = this.cols * sz;
	this.areaH = this.rows * sz;
	this.sz = sz;
	this.vStep = sz;
}
*genPiecePositions() {
	for (let row = 0; row < this.rows; row++)
		for (let col = 0; col < this.cols; col++)
			yield [col, row];
}
marginRatio() {
	return SQUARE_MARGIN_RATIO;
}
getOtherPuzzle() { return [6, "⬡"]; }
dirToDelta(dir) { return squareDirs[dir]; }
shapePts() { return squarePts; }
wallOffsets() { return squareWallOffsets; }
mkPieceShape(parent, x, y, sz) { return mkdiv(parent, x, y, sz, sz); }
edgeVecCoeff() { return 0.5; }
}
class Hex extends Layout{
constructor() { super(); this.N = 6; }
getOtherPuzzle() { return [4, "□"]; }
dirToDelta(dir) { return hexDirs[dir]; }
shapePts() { return hexPts; }
wallOffsets() { return hexWallOffsets; }
edgeVecCoeff() { return 1; }
marginRatio() {
	return HEX_MARGIN_RATIO;
}
layoutShape(w, h, division) {
	this.vRatio = 2 / Math.sqrt(3);
	const hSz = w / (division + 0.5);
	const vRep = h / (division + 1/3);
	const vSz = vRep * 4/3 / this.vRatio;
	let sz = min(hSz, vSz);
	const diam = sz * this.vRatio;
	const rep = diam * 3/4;
	if (hSz < vSz) {
		this.cols = division;
		this.rows = Math.floor((h - diam/4) / rep);
	} else {
		this.rows = division;
		this.cols = Math.floor((w - sz/2) / sz);
	}
	this.setSz(sz);
}
setSz(sz) {
	const diam = sz * this.vRatio;
	const rep = diam * 3/4;
	this.areaW = sz * (this.cols + 0.5);
	this.areaH = rep * this.rows + diam / 4;
	this.vStep = sz * this.vRatio * 3/4;
	this.sz = sz;
}
resize(w, h) {
	const hSz = w / (this.cols + 0.5);
	const vRep = h / (this.rows + 1/3);
	const vSz = vRep * 4/3 / this.vRatio;
	const sz = min(hSz, vSz);
	this.setSz(sz);
}
*genPiecePositions() {
	for (let row = 0; row < this.rows; row++) {
		for (let col = 0; col < this.cols; col++) {
			const d = row % 2 ? 0.5 : 0;
			yield [col + d, row];
		}
	}
}
mkPieceShape(parent, x, y, sz) {
	const w = sz;
	const h = sz * this.vRatio;
	const path = toPath(this.clipPoints(w, h));
	const node = mkdiv(parent, x, y, w, h, {
		clipPath: `polygon(${path})`,
	});
	return node;
}
clipPoints(w, h) {
	const hw = w / 2;
	const hh = h / 2;
	return this.shapePts().map(([x, y]) => {
		return [x * hw + hw, y * hh + hh];
	});
}
}
const mkBtn = (panel, text, handler, spc) => {
	const btn = document.createElement("button");
	btn.textContent = text;
	Object.assign(btn.style, {
		width: "1.5em",
		height: "1.5em",
		marginRight: spc,
		padding: 0,
		font: "bold 1em sans-serif",
		lineHeight: 1,
		pointerEvents: "auto", // 親のpanelがnoneなので。
	});
	btn.style.fontSize = matchMedia("(pointer: coarse)").matches
		 ? TOUCH_FONT_SIZE : FONT_SIZE;
	hook(btn, "click", handler);
	panel.appendChild(btn);
	return btn;
};
const longPress = (btn, shortFun, longFun, t=500) => {
	let timer = null;
	let isLong = false;
	hook(btn, "pointerdown", () => {
		isLong = false;
		timer = setTimeout(() => {
			isLong = true;
			longFun();
		}, t);
	});
	hook(btn, "pointerup", () => {
		clearTimeout(timer);
		timer = null;
		if (!isLong) shortFun();
	});
	hook(btn, "pointercancel", () => {
		clearTimeout(timer);
		timer = null;
	});
};
const derange = n => {
	if (n === 1) return [0];
	let a;
	do {
		a = [...Array(n).keys()];
		for (let i = n - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[a[i], a[j]] = [a[j], a[i]];
		}
	} while (a.some((x, i) => x === i));
	return a;
};
const calcObjPos = (val, avail) => {
	if (val.endsWith("%"))
		return avail * parseFloat(val) / 100;
	return parseFloat(val) || 0;
};
const calcObjFit = (rect, iw, ih, fit) => {
	const scale = {
		contain: min(rect.width / iw, rect.height / ih),
		cover:   max(rect.width / iw, rect.height / ih),
		none: 1,
		"scale-down":
		  min(1, min(rect.width / iw, rect.height / ih))
	}[fit];
	if (scale) return { w: iw * scale, h: ih * scale };
	return { w: rect.width, h: rect.height };
};
const getXRenderer = (img) => {
	if (getCS(img).opacity !== "0") return null;
	const parent = img.parentElement;
	if (!parent) return null;
	for (const e of parent.children) {
		if (e === img) continue;
		if (getCS(e).backgroundImage !== "none") return e;
	}
	return null;
};
const getXRenderBox = (renderer, iw, ih) => {
	const rr = getBBox(renderer);
	const cs = getCS(renderer);
	if (cs.backgroundSize !== "cover")
		// unsupported
		return rr;
	const scale = max(rr.width / iw, rr.height / ih);
	const width = iw * scale;
	const height = ih * scale;
	const pos = cs.backgroundPosition.trim().split(/\s+/);
	const xpos = pos[0] || "50%";
	const ypos = pos[1] || "50%";
	const x = rr.left + calcObjPos(xpos, rr.width - width);
	const y = rr.top + calcObjPos(ypos, rr.height - height);
	return new DOMRect(x, y, width, height);
};
const contentBox = (img) => {
	const or = getBBox(img);
	const s = getCS(img);
	const [bl, br, bt, bb, pl, pr, pt, pb] = [
		s.borderLeftWidth, s.borderRightWidth,
		s.borderTopWidth, s.borderBottomWidth,
		s.paddingLeft, s.paddingRight, s.paddingTop, s.paddingBottom
	].map(parseFloat);
	const x = or.left + bl + pl;
	const y = or.top + bt + pt;
	const w = or.width - bl - br - pl - pr;
	const h = or.height - bt - bb - pt - pb;
	return new DOMRect(x, y, w, h);
};
const imgGeom = (img) => {
	const r = contentBox(img);
	const iw = img.naturalWidth;
	const ih = img.naturalHeight;
	if (!iw || !ih)
		return { imgBox: r, viewBox: r };
	const renderer = getXRenderer(img);
	let ir;
	if (renderer) {
		// X carousel support
		ir = getXRenderBox(renderer, iw, ih)
	} else {
		const cs = getCS(img);
		const sz = calcObjFit(r, iw, ih, cs.objectFit);
		const pos = cs.objectPosition.trim().split(/\s+/);
		const xpos = pos[0] || "50%";
		const ypos = pos[1] || "50%";
		const x = r.left + calcObjPos(xpos, r.width - sz.w);
		const y = r.top + calcObjPos(ypos, r.height - sz.h);
		ir = new DOMRect(x, y, sz.w, sz.h);
	}
	const vr = clipByParents(img, clip(r, ir));
	return { imgBox: ir, viewBox: vr };
};
const clipByParents = (img, rect) => {
	let node = img.parentElement;
	while (node) {
		if (node !== document.scrollingElement) {
			const cs = getCS(node);
			if (cs.overflowX !== "visible" ||
			    cs.overflowY !== "visible") {
				rect = clip(rect, getBBox(node));
			}
		}
		node = node.parentElement;
	}
	return rect;
};
const clip = (rect1, rect2) => {
	const l = max(rect1.left, rect2.left);
	const t = max(rect1.top, rect2.top);
	const r = min(rect1.right, rect2.right);
	const b = min(rect1.bottom, rect2.bottom);
	const w = max(r - l, 0);
        const h = max(b - t, 0);
	return new DOMRect(l, t, w, h);
};
const scrBox = () => {
	return new DOMRect(0, 0, innerWidth, innerHeight);
};
const isFakeImg= img => {
	const cs = getCS(img);
	if (0.0 < cs.opacity && cs.opacity < 1.0)
		// Exclude reddit underlay img (opacity 0.3).
		// X carousel img (opacity 0.0) should not be excluded.
		return true;
	return false;
};
const findLargestImg = () => {
	const sr = scrBox();
	let largest = null;
	let largestArea = 0;
	for (const img of document.querySelectorAll("img")) {
		const vr = clip(sr, getBBox(img));
		if (isFakeImg(img)) continue;
		const r = clipByParents(img, vr);
		if (r.width <= ICON_SIZE || r.height <= ICON_SIZE)
			continue;
		const area = r.width * r.height;
		if (area > largestArea) {
			largest = img;
			largestArea = area;
		}
	}
	return largest;
};
const hook = (el, ev, cb, opt) => el.addEventListener(ev, cb, opt);
const unhook = (el, ev, cb) => el.removeEventListener(ev, cb);
const hookTransition = (el, cb) => {
	for (const e of ["transitionend", "transitioncancel"])
		hook(el, e, cb);
};
const ignoreEvs = (el, evs) => {
	for (const ev of evs)
		hook(el, ev, e => {
			if (e.target.closest('.rotpuzzle-ui'))
				return;
			e.preventDefault();
			e.stopPropagation();
		}, { passive: false });
};
const flashNode = (node, parent, { col=FLASH_COL,
				   t=PIECE_FLASH_T,
				   begOpacity=1.0,
				   cb=null }={}) => {
	const x = node === parent ? "0px" : node.style.left;
	const y = node === parent ? "0px" : node.style.top;
	const el = mkdiv(parent, x, y, node.style.width, node.style.height, {
		background: col,
		pointerEvents: "none",
		opacity: begOpacity,
		zIndex: BIG_Z,
		clipPath: node.style.clipPath,
	});
	kickFlash(el, t);
	hookTransition(el, () => {
		if (cb) cb();
	});
};
const kickFlash = (el, t) => {
	el.style.transition = `opacity ${t}s ease`;
	void el.offsetWidth; // force layout
	el.style.opacity = "0";
	hookTransition(el, () => el.remove());
};
const mkText = (text, w, h, col) => {
	let sz = min(w, h);
	const div = mkdiv(document.body, 0, 0, null, null, {
		fontFamily: "sans-serif",
		fontSize: px(sz),
		color: col,
		whiteSpace: "nowrap" });
	div.textContent = text;
	while ((div.scrollWidth > w || div.scrollHeight > h) && sz > 1) {
		sz -= 1;
		div.style.fontSize = px(sz);
	}
	div.remove();
	return div;
};
const clearOld = () => {
	document.querySelectorAll(".rotpuzzle-root")
		.forEach(el => el.remove());
};
const adjPiece = (p, dir) => {
	return p.slot.nbors[dir]?.piece ?? null;
};
const needWall = (p, dir) => {
	return adjPiece(p, dir)?.grp !== p.grp;
};
const isGrpAlive = g => {
	return [...g].every(p => p.grp === g);
};
const px1 = val => {
	return typeof val === 'string' ? val : val + "px";
};
const px = (...vals) => {
	return vals.map(px1).join(" ");
};
const mkdiv = (parent, x, y, w, h, style={}) => {
	const el = document.createElement("div");
	Object.assign(el.style, {
		position: "absolute",
		left: px(x), top: px(y),
		width: px(w), height: px(h) });
	Object.assign(el.style, style);
	parent.appendChild(el);
	return el;
};
const addStyle = (el, params) => { Object.assign(el.style, params); };
const getBBox = el => { return el.getBoundingClientRect(); };
const getCS = getComputedStyle;
const docSz = () => [ document.documentElement.clientWidth,
		      document.documentElement.clientHeight ];
const mod = (m, n) => {
	return ((m % n) + n) % n;
};
const max = Math.max;
const min = Math.min;
const toPath = (pts) => {
	return pts.map(([x, y]) => `${x}px ${y}px`).join(',');
};
/* cut-from */
const clamp = (x, a, b) => {
	if (a > b) [a, b] = [b, a];
	return min(max(x, a), b);
};
const centerNode = node => {
	const r = getBBox(node);
	const iCenter = (r.top + r.bottom) / 2;
	const vCenter = window.innerHeight / 2;
	window.scrollBy({top: iCenter - vCenter, left: 0, behavior: "smooth" });
};
const toPx = val => {
	const div = mkdiv(document.body, 0, 0, val, val,
			  { visibility: "hidden" });
	const px = parseFloat(getCS(div).width);
	div.remove();
	return px;
};
const clearDbg = (...args) => {
	if (window.devkit)
		return window.devkit.clearDbg(...args);
};
const msg = (...args) => {
	if (window.devkit)
		return window.devkit.msg(...args);
	else
		console.log(...args);
};
const waitForImage = (img) => {
	if (img.complete) {
		return Promise.resolve();
	}
	return new Promise((resolve, reject) => {
		hook(img, "load", resolve, { once: true });
		hook(img, "error", reject, { once: true });
	});
};
const runOnImgs = async (imgs) => {
	await Promise.all([...imgs].map(waitForImage));
	for (const img of imgs)
		runPuzzle(img, newCfg());
};
const setUrlParam = (name, val) => {
	if (this.isBookmarklet) return;
	const url = new URL(location.href);
	url.searchParams.set(name, val);
	history.replaceState(null, "", url);
};
const isHttpUrl = value => {
	try {
		const url = new URL(value);
		return url.protocol === "http:" || url.protocol === "https:";
	} catch {
		return false;
	}
};
const chkParams = () => {
	const params = new URLSearchParams(location.search);
	const src = params.get("src");
	if (!src || !isHttpUrl(src)) return;
	const img = document.querySelector(".rotpuzzle-target");
	if (!img) return;
	img.src = "";
	img.complete = false;
	img.src = src;
	const page = params.get("page");
	if (!page || !isHttpUrl(page)) return;
	const link = document.querySelector("#page");
	link.href = page;
	link.target = "_blank";
	link.rel = "noopener noreferrer";
	link.textContent = "(Source page)";
};
const setCfgInt = (cfg, params, name) => {
	const s = params.get(name);
	if (!s) return;
	const n = Number(s);
	if (!Number.isInteger(n)) return;
	cfg[name] = n;
};
/* cut-to */
const newCfg = (ovwriteCfg={}) => {
	const cfg = { shape: DFLT_SHAPE,
		      division: DFLT_DIVISION,
		      hasWall: DFLT_HAS_WALL,
		      wallW: DFLT_WALL_W,
/* cut-from */
		      orient: 0,
/* cut-to */
		      shuff: true };
/* cut-from */
	const params = new URLSearchParams(location.search);
	setCfgInt(cfg, params, "shape");
	setCfgInt(cfg, params, "division");
	setCfgInt(cfg, params, "hasWall");
	setCfgInt(cfg, params, "wallW");
	setCfgInt(cfg, params, "shuff");
	setCfgInt(cfg, params, "orient");
/* cut-to */
	Object.assign(cfg, ovwriteCfg);
	return cfg;
};
const runPuzzle = (img, cfg) => {
	const puzzle = new Puzzle(img, cfg);
	try {
		puzzle.startUI();
	} catch (e) {
		if (typeof e !== "string") throw e;
		alert(e);
	}
};
const init = () => {
	clearOld();
/* cut-from */
	chkParams();
	const imgs = document.querySelectorAll(".rotpuzzle-target");
	if (imgs.length) {
		runOnImgs(imgs);
		return;
	}
/* cut-to */
	runPuzzle(findLargestImg(), newCfg());
};
init();
})()
