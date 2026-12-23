import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import { GameComponent } from './game.component';

describe('GameComponent', () => {
  let component: GameComponent;
  let fixture: ComponentFixture<GameComponent>;
  let defaultComputerMode: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameComponent]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(GameComponent);
    component = fixture.componentInstance;
    defaultComputerMode = (component as any).playWithComputer;
    (component as any).playWithComputer = false; // Preserve manual-turn fixtures for legacy tests.
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
    expect(defaultComputerMode).toBeTrue();
  });

  it('ends an unattempted shot after 15 seconds and advances exactly one turn', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    expect(game.currentTeam).toBe(1);
    tick(14999);
    expect(game.currentTeam).toBe(1);
    tick(1);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    tick(1000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('does not expire an airborne shot at the preparation deadline', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    tick(14000);
    game.chargePower = 18;
    game.shoot();
    tick(1000);
    expect(game.currentTeam).toBe(1);
    expect(game.shotInProgress).toBeTrue();
    tick(4000);
    expect(game.currentTeam).toBe(2);
    game.ngOnDestroy();
  }));

  it('a defender jump blocks a nearby release and counts the shot once', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.defenderJumpUntil = Date.now() + 500;
    game.shoot();
    game.ball.x = 160;
    game.ball.y = 465;
    game.checkDefenderBlock();
    tick(500);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    expect(game.shotInProgress).toBeFalse();
    tick(4000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('telegraphs the defender jump with a crouch and landing recovery that cannot block', fakeAsync(() => {
    const game = component as any;
    const defender = new Image();
    Object.defineProperties(defender, { naturalWidth: { value: 100 }, width: { value: 100 }, height: { value: 100 }, complete: { value: true } });
    game.defenderImages.idle = defender;
    game.defenderImages.jump = defender;
    const draw = spyOn(game.ctx, 'drawImage');
    game.resetBallForNextShot();
    const start = Date.now();
    game.turnStartedAt = start - 1000; // visible wind-up
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 160;
    game.ball.y = 465;
    game.drawDefender(720);
    const windupY = draw.calls.mostRecent().args[2] as number;
    game.turnStartedAt = start - 500;
    draw.calls.reset();
    game.drawDefender(720);
    expect(windupY).toBeGreaterThan(draw.calls.mostRecent().args[2] as number);
    game.turnStartedAt = start - 1000;
    game.checkDefenderBlock();
    expect(game.shotBlocked).toBeFalse();
    game.turnStartedAt = start - 1300;
    draw.calls.reset();
    game.drawDefender(720);
    expect(draw.calls.mostRecent().args[2] as number).toBeLessThan(windupY);
    game.checkDefenderBlock();
    expect(game.shotBlocked).toBeTrue();
    tick(500);
    game.ngOnDestroy();
  }));

  it('a pursuing defender blocks at his current position rather than his starting position', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.defenderX = 260;
    game.defenderJumpUntil = Date.now() + 500;
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 280;
    game.ball.y = 465;
    game.checkDefenderBlock();
    expect(game.shotBlocked).toBeTrue();
    tick(500);
    game.ngOnDestroy();
  }));

  it('ignores a release after the 15-second shot clock has already advanced the turn', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startCharge();
    tick(15000);
    game.stopCharge();
    expect(game.currentTeam).toBe(2);
    expect(game.shotInProgress).toBeFalse();
    expect(game.team2Players[0].shots).toBe(0);
    game.ngOnDestroy();
  }));

  it('draws the matching black-shirt defender jumping in front of the shooter', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_jump.png';
    await defender.decode();
    game.defenderImages.jump = defender;
    const draw = spyOn(game.ctx, 'drawImage');
    game.defenderJumpUntil = Date.now() + 1000;
    game.drawDefender(720);
    const call = draw.calls.mostRecent().args;
    expect(call[0]).toBe(game.defenderImages.jump);
    expect(call[1] as number).toBeGreaterThan(100);
    expect(call[1] as number).toBeLessThan(300);
    expect(call[4] as number).toBeLessThan(320);
  });

  it('keeps the active shot clock when a stale nextTurn callback arrives', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.nextTurn();
    tick(15000);
    expect(game.currentTeam).toBe(2);
    game.ngOnDestroy();
  }));

  it('advances after a scored ball stops at the hoop instead of waiting for a bounce', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(3);
    tick(2000);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(1);
    tick(4000);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('plays the net sound once when a ball enters the basket, never on a miss', fakeAsync(() => {
    const game = component as any;
    const net = new Audio();
    const score = new Audio();
    game.netSound = net;
    game.scoreSound = score;
    const play = spyOn(game, 'playSound');
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 300;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(play).not.toHaveBeenCalled();
    game.ball.x = 1050;
    game.checkBasket();
    game.checkBasket();
    expect(play.calls.allArgs().filter((args: unknown[]) => args[0] === net).length).toBe(1);
    expect(play.calls.allArgs().filter((args: unknown[]) => args[0] === score).length).toBe(1);
    tick(4000);
    game.ngOnDestroy();
  }));

  it('lets a made ball exit the net before the net sways, then clears the sway on the next turn', fakeAsync(() => {
    const game = component as any;
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_4 = image;
    spyOn(game.ctx, 'drawImage');
    spyOn(window, 'requestAnimationFrame');
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    game.draw(1016);
    expect(game.netSwayStartedAt).toBeNull();
    tick(400);
    game.draw(1032);
    expect(game.ball.y).toBeGreaterThan(game.basket.y + 110);
    expect(game.netSwayStartedAt).not.toBeNull();
    tick(1500);
    expect(game.netSwayStartedAt).toBeNull();
    tick(2200);
    game.ngOnDestroy();
  }));

  it('schedules only one animation frame when draw is called repeatedly', () => {
    const game = component as any;
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_4 = image;
    game.animationFrameId = null;
    const request = spyOn(window, 'requestAnimationFrame').and.returnValue(123);
    game.draw(1016);
    game.draw(1032);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('cancels the pending animation frame and ignores draws after destruction', () => {
    const game = component as any;
    game.animationFrameId = 123;
    const cancel = spyOn(window, 'cancelAnimationFrame');
    const request = spyOn(window, 'requestAnimationFrame');
    game.ngOnDestroy();
    expect(cancel).toHaveBeenCalledOnceWith(123);
    game.draw(1016);
    expect(request).not.toHaveBeenCalled();
  });

  it('does not overwrite shared teams when storage returns after destruction', async () => {
    const game = component as any;
    const originalName = game.team1.name;
    let finish!: (teams: any) => void;
    const delayedTeams = new Promise<any>(resolve => { finish = resolve; });
    spyOn(game.sqliteService, 'loadTeams').and.returnValue(delayedTeams);
    const loading = game.loadTeams();
    game.ngOnDestroy();
    finish({
      team1: { name: 'Stale team', players: [{ name: 'Stale player' }] },
      team2: { name: 'Other stale team', players: [{ name: 'Other stale player' }] },
    });
    await loading;
    expect(game.team1.name).toBe(originalName);
  });

  it('renders the rim fixed while the lower net is a separately moving layer', async () => {
    const game = component as any;
    const staticBasket = new Image();
    staticBasket.src = 'assets/mock-basket-static.png';
    const net = new Image();
    net.src = 'assets/mock-net-sway.png';
    await Promise.all([staticBasket.decode(), net.decode()]);
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_4 = image;
    game.mockBasketStaticImage = staticBasket;
    game.mockNetSwayImage = net;
    const draw = spyOn(game.ctx, 'drawImage');
    spyOn(window, 'requestAnimationFrame');
    game.netSwayStartedAt = Date.now() - 150;
    game.draw(1016);
    const staticDraw = draw.calls.allArgs().find((args: unknown[]) => args[0] === staticBasket);
    const netDraws = draw.calls.allArgs().filter((args: unknown[]) => args[0] === net);
    expect(staticDraw).toBeDefined();
    expect(netDraws.length).toBeGreaterThan(1);
    expect(netDraws.some((args: unknown[]) => args[5] !== staticDraw![1])).toBeTrue();
  });

  it('recognizes a narrow release window only on a real descending make, with one net sound', fakeAsync(() => {
    const game = component as any;
    const net = new Audio();
    const score = new Audio();
    game.netSound = net;
    game.scoreSound = score;
    const play = spyOn(game, 'playSound');
    game.resetBallForNextShot();
    game.chargePower = 27.7;
    game.angle = 65;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = -2;
    game.checkBasket();
    expect(game.cleanStreak).toBe(0);
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.cleanStreak).toBe(1);
    expect(game.team1Points).toBe(3);
    expect(game.lastShotClean).toBeTrue();
    expect(play.calls.allArgs().filter((args: unknown[]) => args[0] === net).length).toBe(1);
    tick(3100);
    game.ngOnDestroy();
  }));

  it('keeps team clean streaks across opponents but a missed shot resets only the shooter streak', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    const make = () => {
      game.chargePower = 27.7;
      game.angle = 65;
      game.shoot();
      game.ball.x = 1050;
      game.ball.y = 300;
      game.ball.velY = 2;
      game.checkBasket();
      tick(3100);
    };
    make();
    expect(game.cleanStreak).toBe(0); // now the other team's turn
    game.nextTurn(true);
    make();
    expect(game.cleanStreaks[0]).toBe(2);
    expect(game.team1Points).toBe(6);
    game.chargePower = 27.7;
    game.angle = 65;
    game.shoot();
    game.nextTurn(true); // team 2 missed; team 1's streak survives
    expect(game.cleanStreak).toBe(2);
    expect(game.matchCleanStreak.count).toBe(2);
    game.chargePower = 18;
    game.shoot();
    game.nextTurn(true); // team 1 missed; its streak ends
    expect(game.cleanStreaks[0]).toBe(0);
    game.ngOnDestroy();
  }));

  it('highlights the best clean streak on the match end screen without changing score', () => {
    const game = component as any;
    game.bestCleanStreaks = [3, 1];
    game.showMatchEnd = true;
    fixture.detectChanges();
    const highlight = fixture.nativeElement.querySelector('.clean-streak-highlight');
    expect(highlight?.textContent).toContain(game.team1.name);
    expect(highlight?.textContent).toContain('3');
    expect(game.team1Points).toBe(0);
    expect(game.team2Points).toBe(0);
  });

  it('awards three points for a make from the untouched starting spot even without a top exit', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.ballExitedTop = false;
    game.checkBasket();
    expect(game.team1Points).toBe(3);
    expect(game.team1Players[0].points).toBe(3);
    tick(4000);
    game.ngOnDestroy();
  }));

  it('awards two points after the shooter walks closer even if the ball exits the top', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startMove(1);
    game.updateMovement(0.25);
    game.stopMove(1);
    expect(game.playerX).toBeGreaterThan(20);
    game.chargePower = 18;
    game.shoot();
    game.ballExitedTop = true;
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(2);
    expect(game.team1Players[0].points).toBe(2);
    tick(4000);
    game.ngOnDestroy();
  }));

  it('does not award points for a missed shot after movement', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startMove(1);
    game.updateMovement(0.25);
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 300;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(0);
    expect(game.team1Players[0].points).toBe(0);
    tick(5000);
    game.ngOnDestroy();
  }));

  it('keeps a moved shot worth two after returning to start and restores three next turn', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.startMove(1);
    game.updateMovement(0.5);
    game.startMove(-1);
    game.updateMovement(0.5);
    expect(game.playerX).toBe(20);
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team1Points).toBe(2);
    tick(4000);
    expect(game.availablePoints).toBe(3);
    game.ngOnDestroy();
  }));

  it('stops the shooter at the defender while the defender keeps hands down', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    game.startMove(1);
    game.updateMovement(1);
    expect(game.playerX).toBeLessThanOrEqual(110);
    expect(game.hasPassedDefender).toBeFalse();
    game.ngOnDestroy();
  }));

  it('moves with a held on-screen right button and stops when released', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    const right = fixture.nativeElement.querySelector('[aria-label="Move right"]') as HTMLButtonElement;
    expect(right).not.toBeNull();
    right.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    game.updateMovement(0.25);
    expect(game.playerX).toBeGreaterThan(20);
    right.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    const stoppedAt = game.playerX;
    game.updateMovement(0.25);
    expect(game.playerX).toBe(stoppedAt);
    game.ngOnDestroy();
  }));

  it('places both movement buttons beneath the left-hand power control', () => {
    const root = fixture.nativeElement as HTMLElement;
    const power = root.querySelector('img[src="assets/powerButton.png"]')!.closest('button')!;
    const left = root.querySelector('[aria-label="Move left"]')!;
    const right = root.querySelector('[aria-label="Move right"]')!;
    expect(left.getBoundingClientRect().top).toBeGreaterThan(power.getBoundingClientRect().bottom);
    expect(left.getBoundingClientRect().top).toBeLessThan(window.innerHeight / 2);
    expect(right.getBoundingClientRect().right).toBeLessThan(window.innerWidth / 2);
  });

  it('lets desktop players move with the arrow keys', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.userInteracted = true;
    game.keyDown(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    game.updateMovement(0.25);
    expect(game.playerX).toBeGreaterThan(20);
    game.keyUp(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    const stoppedAt = game.playerX;
    game.updateMovement(0.25);
    expect(game.playerX).toBe(stoppedAt);
    game.ngOnDestroy();
  }));

  it('alternates running-leg frames in either direction and restores the idle pose on stop', async () => {
    const game = component as any;
    const idle = new Image();
    idle.src = 'assets/player_4.png';
    const run0 = new Image();
    run0.src = 'assets/player_run_0.png';
    const run1 = new Image();
    run1.src = 'assets/player_run_1.png';
    await Promise.all([idle.decode(), run0.decode(), run1.decode()]);
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_4 = idle;
    game.runImages = [run0, run1];
    game.lastTimestamp = 1000;
    const draw = spyOn(game.ctx, 'drawImage');
    spyOn(window, 'requestAnimationFrame');
    const scale = spyOn(game.ctx, 'scale').and.callThrough();
    game.startMove(1);
    game.draw(1016);
    expect(draw.calls.allArgs().some((args: unknown[]) => args[0] === run0 || args[0] === run1)).toBeTrue();
    draw.calls.reset();
    game.startMove(-1);
    game.draw(1136);
    expect(draw.calls.allArgs().some((args: unknown[]) => args[0] === run0 || args[0] === run1)).toBeTrue();
    expect(scale).toHaveBeenCalledWith(-1, 1);
    draw.calls.reset();
    game.stopMove(-1);
    game.draw(1152);
    expect(draw.calls.allArgs().some((args: unknown[]) => args[0] === idle)).toBeTrue();
    expect(draw.calls.allArgs().some((args: unknown[]) => args[0] === run0 || args[0] === run1)).toBeFalse();
  });

  it('shows the shot value changing from three to two after movement', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    fixture.detectChanges();
    const value = fixture.nativeElement.querySelector('.shot-value') as HTMLElement;
    expect(value).not.toBeNull();
    expect(value.textContent).toContain('3 PT');
    game.startMove(1);
    game.updateMovement(0.25);
    fixture.detectChanges();
    expect(value.textContent).toContain('2 PT');
    game.ngOnDestroy();
  }));

  it('keeps the charging ball in the moving shooter’s hands', fakeAsync(() => {
    const game = component as any;
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_2 = image;
    game.gameCanvas.nativeElement.width = 1300;
    game.gameCanvas.nativeElement.height = 720;
    spyOn(game.ctx, 'drawImage');
    spyOn(window, 'requestAnimationFrame');
    game.resetBallForNextShot();
    game.charging = true;
    game.playerState = 'player_2';
    game.startMove(1);
    game.lastTimestamp = 1000;
    game.draw(1016);
    expect(game.ball.x).toBeCloseTo(game.getChargingBallPosition(720).x, 1);
    game.ngOnDestroy();
  }));

  it('lets the shooter pass while the defender is raising his hands', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 950;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.playerX).toBeGreaterThan(110);
    expect(game.hasPassedDefender).toBeTrue();
    game.ngOnDestroy();
  }));

  it('also allows passing while hands are up or lowering', fakeAsync(() => {
    const game = component as any;
    for (const phase of [1200, 1850]) {
      game.resetBallForNextShot();
      game.turnStartedAt = Date.now() - phase;
      game.startMove(1);
      game.updateMovement(1);
      expect(game.hasPassedDefender).toBeTrue();
    }
    game.ngOnDestroy();
  }));

  it('makes the defender chase after the shooter passes him', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 1200;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.hasPassedDefender).toBeTrue();
    game.updateMovement(1);
    expect(game.defenderX).toBeGreaterThan(140);
    expect(game.defenderX).toBeLessThan(game.playerX);
    game.ngOnDestroy();
  }));

  it('does not let the shooter cross back through an idle defender', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 1200;
    game.startMove(1);
    game.updateMovement(1);
    game.updateMovement(1);
    const defenderBefore = game.defenderX;
    game.turnStartedAt = Date.now();
    game.startMove(-1);
    game.updateMovement(2);
    expect(game.playerX).toBeGreaterThan(defenderBefore - 30);
    expect(game.defenderX).toBeGreaterThanOrEqual(140);
    game.ngOnDestroy();
  }));

  it('turns the defender sprite toward the shooter after a pass', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_idle.png';
    await defender.decode();
    game.defenderImages.idle = defender;
    game.turnStartedAt = Date.now();
    game.playerX = 300;
    game.hasPassedDefender = true;
    const scale = spyOn(game.ctx, 'scale').and.callThrough();
    game.drawDefender(720);
    expect(scale).toHaveBeenCalledWith(-1, 1);
  });

  it('shows raised arms while the defender is preparing to jump', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_jump.png';
    await defender.decode();
    game.defenderImages.jump = defender;
    game.turnStartedAt = Date.now() - 950;
    const draw = spyOn(game.ctx, 'drawImage');
    game.drawDefender(720);
    expect(draw.calls.mostRecent().args[0]).toBe(defender);
  });

  it('blends between lowered and raised hands during the transition', async () => {
    const game = component as any;
    const idle = new Image();
    const jump = new Image();
    idle.src = 'assets/defender_idle.png';
    jump.src = 'assets/defender_jump.png';
    await Promise.all([idle.decode(), jump.decode()]);
    game.defenderImages.idle = idle;
    game.defenderImages.jump = jump;
    game.turnStartedAt = Date.now() - 950;
    const draw = spyOn(game.ctx, 'drawImage');
    game.drawDefender(720);
    expect(draw.calls.allArgs().map((args: unknown[]) => args[0])).toContain(idle);
    expect(draw.calls.allArgs().map((args: unknown[]) => args[0])).toContain(jump);
  });

  it('does not block a shot when the defender is not jumping', fakeAsync(() => {
    const game = component as any;
    game.resetBallForNextShot();
    game.chargePower = 18;
    game.shoot();
    game.ball.x = 160;
    game.ball.y = 465;
    game.turnStartedAt = Date.now();
    game.defenderJumpUntil = 0;
    game.checkDefenderBlock();
    expect(game.shotBlocked).toBeFalse();
    expect(game.shotInProgress).toBeTrue();
    game.ngOnDestroy();
  }));

  it('ends the match after the twentieth attempt expires', fakeAsync(() => {
    const game = component as any;
    game.shotCount = 19;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    tick(15000);
    expect(game.showMatchEnd).toBeTrue();
    expect(game.team2Players[0].shots).toBe(1);
    game.ngOnDestroy();
  }));

  it('transfers a dribbled ball to the computer when the human approaches a guarding defender', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now(); // defender's hands are down
    game.ball.x = game.defenderX + 50;
    game.ball.y = 680;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.currentTeam).toBe(2);
    expect(game.shotCount).toBe(0);
    expect(game.team1Players[0].shots).toBe(0);
    expect(game.playerX).toBeGreaterThan(110);
    game.ngOnDestroy();
  }));

  it('does not steal when the ball is away from the defender despite the shooter approaching', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    game.ball.x = 500;
    game.ball.y = 50;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.currentTeam).toBe(1);
    expect(game.shotCount).toBe(0);
    game.ngOnDestroy();
  }));

  it('lets the computer steal a reachable dribble without requiring the ball to touch the floor', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    game.ball.x = game.defenderX + 50;
    game.ball.y = 580;
    game.startMove(1);
    game.updateMovement(1);
    expect(game.currentTeam).toBe(2);
    expect(game.shotCount).toBe(0);
    game.ngOnDestroy();
  }));

  it('lets the human approach the black-shirt ball carrier and steal with a single power press', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.computerShoots();
    game.defenderX = 400;
    game.ball.x = 170;
    game.ball.y = 620;
    game.startCharge();
    expect(game.currentTeam).toBe(2);
    expect(game.charging).toBeFalse();
    game.stopCharge();
    game.defenderX = 140;
    game.playerX = 130;
    game.startMove(1);
    game.updateMovement(0.2);
    expect(game.defenderX).toBeGreaterThan(140);
    game.ball.x = game.defenderX + 20;
    game.startCharge();
    expect(game.currentTeam).toBe(1);
    expect(game.charging).toBeFalse();
    expect(game.shotCount).toBe(1);
    game.stopCharge();
    expect(game.shotInProgress).toBeFalse();
    tick(2200);
    expect(game.currentTeam).toBe(1);
    expect(game.shotInProgress).toBeFalse();
    game.startMove(1);
    const x = game.playerX;
    game.updateMovement(0.2);
    expect(game.playerX).toBeGreaterThan(x);
    game.startCharge();
    game.chargePower = 18;
    game.stopCharge();
    expect(game.shotInProgress).toBeTrue();
    game.nextTurn(true);
    expect(game.shotCount).toBe(2);
    expect(game.currentTeam).toBe(1);
    expect(game.team1Players[0].shots).toBe(1);
    game.ngOnDestroy();
    tick(1500); // settle shot pose and power-button debounce
  }));

  it('does not repeat a defensive steal for a held power button or space key', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.defenderX = 400;
    game.ball.x = 170;
    game.ball.y = 620;
    game.startCharge();
    game.defenderX = 140;
    game.ball.x = 170;
    game.startCharge();
    expect(game.currentTeam).toBe(2);
    game.stopCharge();
    game.keyDown(new KeyboardEvent('keydown', { code: 'Space' }));
    expect(game.currentTeam).toBe(1);
    game.keyDown(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
    expect(game.charging).toBeFalse();
    game.keyUp(new KeyboardEvent('keyup', { code: 'Space' }));
    expect(game.shotInProgress).toBeFalse();
    game.ngOnDestroy();
  }));

  it('a steal replaces the human attempt without stealing an extra slot or charging the robbed player', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    game.ball.x = game.defenderX + 50;
    game.ball.y = 680;
    game.startMove(1);
    game.updateMovement(1);
    game.nextTurn(true);
    expect(game.shotCount).toBe(1);
    expect(game.team1Players[0].shots).toBe(0);
    expect(game.team2Players[0].shots).toBe(1);
    expect(game.currentTeam).toBe(2); // the next scheduled slot is still the computer's
    game.nextTurn(true);
    expect(game.shotCount).toBe(2);
    expect(game.team2Players[0].shots).toBe(2);
    expect(game.currentTeam).toBe(1);
    expect(game.currentPlayerIndex).toBe(1);
    game.ngOnDestroy();
  }));

  it('makes a computer release on a roll below 40% after visible flight', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0.39);
    game.computerShoots();
    tick(1000);
    expect(game.shotInProgress).toBeTrue();
    expect(game.team2Points).toBe(0);
    tick(1199);
    expect(game.team2Points).toBe(0);
    tick(1);
    expect(game.team2Points).toBe(2);
    expect(game.team2Players[0].points).toBe(2);
    tick(850);
    expect(game.currentTeam).toBe(1);
    expect(game.team2Players[0].shots).toBe(1);
    tick(1500); // settle the score banner
    game.ngOnDestroy();
  }));

  it('misses on a roll at the 40% boundary even if physics touches the hoop', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0.4);
    game.computerShoots();
    tick(1000);
    game.ball.x = 1050;
    game.ball.y = 300;
    game.ball.velY = 2;
    game.checkBasket();
    expect(game.team2Points).toBe(0);
    tick(1600);
    expect(game.team2Points).toBe(0);
    expect(game.team2Players[0].shots).toBe(1);
    expect(game.currentTeam).toBe(1);
    game.ngOnDestroy();
  }));

  it('uses the selected 80% accuracy for a hard computer turn', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.difficulty = 'hard';
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0.79);
    game.computerShoots();
    tick(2200);
    expect(game.team2Points).toBe(2);
    tick(850);
    tick(1500); // settle score banner
    game.ngOnDestroy();
  }));

  it('locks charge, aim and direct shooting controls throughout computer possession', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.userInteracted = true;
    game.keyDown(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
    game.keyDown(new KeyboardEvent('keydown', { code: 'Space' }));
    game.startAngleCharge();
    game.startCharge();
    game.chargePower = 12;
    game.shoot();
    expect(game.angleCharging).toBeFalse();
    expect(game.charging).toBeFalse();
    expect(game.shotInProgress).toBeFalse();
    game.ngOnDestroy();
  }));

  it('renders the stealing defender as the computer ball carrier facing the basket', async () => {
    const game = component as any;
    const defender = new Image();
    defender.src = 'assets/defender_idle.png';
    await defender.decode();
    game.playWithComputer = true;
    game.currentTeam = 2;
    game.playerX = 270;
    game.defenderX = 90;
    game.defenderImages.idle = defender;
    const draw = spyOn(game.ctx, 'drawImage');
    const scale = spyOn(game.ctx, 'scale').and.callThrough();
    game.drawDefender(720);
    expect(draw.calls.mostRecent().args[0]).toBe(defender);
    expect(draw.calls.mostRecent().args[1]).toBe(270);
    expect(scale).toHaveBeenCalledWith(-1, 1);
  });

  it('keeps the human in defender pose while the black-shirt computer shoots', fakeAsync(() => {
    const game = component as any;
    const blackShirt = new Image();
    Object.defineProperties(blackShirt, { naturalWidth: { value: 194 }, width: { value: 194 }, height: { value: 414 }, complete: { value: true } });
    game.defenderImages.idle = blackShirt;
    game.defenderImages.jump = blackShirt;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0.9);
    game.computerShoots();
    tick(1000);
    expect(game.playerState).toBe('player_4');
    const draw = spyOn(game.ctx, 'drawImage');
    game.drawDefender(720);
    expect(draw.calls.mostRecent().args[0]).toBe(blackShirt);
    tick(1550);
    game.ngOnDestroy();
  }));

  it('finishes in exactly twenty slots after a steal and counts the extra computer attempt only', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    game.ball.x = game.defenderX + 50;
    game.ball.y = 680;
    game.startMove(1);
    game.updateMovement(1);
    for (let slot = 0; slot < 20; slot++) game.nextTurn(true);
    expect(game.shotCount).toBe(20);
    expect(game.showMatchEnd).toBeTrue();
    expect(game.team1Players.reduce((n: number, p: any) => n + p.shots, 0)).toBe(9);
    expect(game.team2Players.reduce((n: number, p: any) => n + p.shots, 0)).toBe(11);
    game.ngOnDestroy();
  }));

  it('credits a stolen-ball make to the defender and then gives the scheduled computer slot', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now();
    spyOn(Math, 'random').and.returnValue(0);
    game.ball.x = game.defenderX + 50;
    game.ball.y = 680;
    game.startMove(1);
    game.updateMovement(1);
    tick(2000); // recover the ball, move past the human, release
    expect(game.shotInProgress).toBeTrue();
    expect(game.team1Points).toBe(0);
    tick(1200);
    expect(game.team2Points).toBe(2);
    expect(game.team2Players[0].points).toBe(2);
    tick(850);
    expect(game.shotCount).toBe(1);
    expect(game.currentTeam).toBe(2);
    expect(game.team1Players[0].shots).toBe(0);
    tick(1500); // finish the score banner without triggering another release
    game.ngOnDestroy();
  }));

  it('ignores a late human movement release while the computer is driving', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.computerShoots();
    game.stopMove(1);
    expect(game.computerMoving).toBeTrue();
    expect(game.movementDirection).toBe(0);
    game.ngOnDestroy();
  }));

  it('lets scheduled computer offense pass a vulnerable human defender before shooting', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 200;
    spyOn(Math, 'random').and.returnValue(0.8);
    game.computerShoots();
    tick(1000);
    expect(game.hasPassedDefender).toBeTrue();
    expect(game.playerX).toBeGreaterThan(110);
    expect(game.shotInProgress).toBeTrue();
    expect(game.shotPoints).toBe(2);
    expect(game.ball.x).toBeCloseTo(game.getChargingBallPosition(720).x, 0);
    game.ngOnDestroy();
  }));

  it('does not teleport the computer an extra drive after its rendered movement', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.turnStartedAt = Date.now() - 1200;
    game.computerShoots();
    game.updateMovement(0.8);
    const positionBeforeRelease = game.playerX;
    tick(1000);
    expect(game.playerX).toBeGreaterThan(positionBeforeRelease);
    expect(game.playerX).toBeLessThanOrEqual(200);
    game.ngOnDestroy();
  }));

  it('animates the computer ball toward the basket before resolving the roll', fakeAsync(() => {
    const game = component as any;
    const image = new Image();
    for (const key of ['ballImage', 'basketUpImage', 'basketDownImage', 'targetImage',
      'mockBasketUpImage', 'mockBasketDownImage', 'backgroundImage']) game[key] = image;
    game.playerImages.player_4 = image;
    game.playerImages.player_3 = image;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0);
    spyOn(window, 'requestAnimationFrame');
    spyOn(game.ctx, 'drawImage');
    game.computerShoots();
    tick(1000);
    const releaseX = game.ball.x;
    tick(600);
    game.draw(1016);
    expect(game.ball.x).toBeGreaterThan(releaseX);
    expect(game.ball.x).toBeLessThan(1050);
    expect(game.team2Points).toBe(0);
    game.ngOnDestroy();
  }));

  it('does not let a stale computer score banner callback alter a later turn', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0);
    game.computerShoots();
    tick(2200);
    game.nextTurn(true);
    game.displayScoreText = true; // a newer turn has its own score display
    tick(1500);
    expect(game.displayScoreText).toBeTrue();
    game.ngOnDestroy();
  }));

  it('clears the computer score banner when its turn ends', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1;
    game.currentTeam = 2;
    game.resetBallForNextShot();
    spyOn(Math, 'random').and.returnValue(0);
    game.computerShoots();
    tick(2200);
    expect(game.displayScoreText).toBeTrue();
    tick(850);
    expect(game.currentTeam).toBe(1);
    expect(game.displayScoreText).toBeFalse();
    tick(1150);
    game.ngOnDestroy();
  }));

  it('cancels a delayed computer shot if the team has already changed', fakeAsync(() => {
    const game = component as any;
    game.playWithComputer = true;
    game.shotCount = 1; // computer's scheduled slot
    game.currentTeam = 2;
    game.resetBallForNextShot();
    game.computerShoots();
    game.nextTurn(true);
    tick(1000);
    expect(game.currentTeam).toBe(1);
    expect(game.shotInProgress).toBeFalse();
    game.ngOnDestroy();
  }));
});
