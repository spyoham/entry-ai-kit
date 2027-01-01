export default function (t) {
    // the bird goes under one of a kind until something has happened
    const meet = (kind, happened) => t.until(happened, 20, () => {
        const c = t.object('thing').clones.find((c) => c.costume === kind && c.y > -100);
        if (c) t.put('hero', c.x, c.y);
    });
    t.frames(20).shot('제목').click('go').frames(5).press('right', 20).expect('hero.x > 50');
    meet('star', 'score >= 150').shot('게임').set('left', 29.9);
    meet('magnet', 'level === 2 && magnet > 4').frames(20).shot('2단계, 자석');
    t.set('left', 0.1).frames(110).expect('best >= 150').shot('끝').choose(1).frames(5).expect('score === 0 && left > 44', '다시 시작하면 처음부터가 아님').set('lives', 1);
    meet('rock', 'lives === 0').frames(110).shot('짐');
}
