jest.mock('../../call/callManager', () => ({ handleIncomingCall: jest.fn() }));
jest.mock('../notificationNavigation', () => ({ navigateFromNotification: jest.fn() }));

const { parseDeepLink, handleDeepLinkUrl, onNavigationStateChange } = require('../deepLinks');
const { navigationRef } = require('../../navigation/navigationRef');
const { navigateFromNotification } = require('../notificationNavigation');

describe('parseDeepLink', () => {
  it.each([
    ['https://cuore.health/app/consultation/apt_123', { screen: 'AppointmentDetails', data: { appointmentId: 'apt_123' } }],
    ['https://www.cuore.health/app/consultation/apt_123?utm=wa', { screen: 'AppointmentDetails', data: { appointmentId: 'apt_123' } }],
    ['https://cuore.health/app/cuorecare/book', { screen: 'BookConsultation', data: {} }],
    ['cuore://consultation/apt_9', { screen: 'AppointmentDetails', data: { appointmentId: 'apt_9' } }],
    ['cuore://app/consultation/apt_9', { screen: 'AppointmentDetails', data: { appointmentId: 'apt_9' } }],
    ['cuore://register?doctor=JR-7496-CD', { screen: 'Register', data: { doctorCode: 'JR-7496-CD' } }],
    ['https://cuore.health/register?utm=x&doctor=TEST01', { screen: 'Register', data: { doctorCode: 'TEST01' } }],
    ['cuore://cuorecare/book', { screen: 'BookConsultation', data: {} }],
  ])('%s', (url, expected) => {
    expect(parseDeepLink(url)).toEqual(expected);
  });

  it.each([
    'https://evil.example/app/consultation/1',
    'https://cuore.health/consultation/1',
    'https://cuore.health/app/consultation',
    'cuore://unknown',
    'cuore://register',
    'cuore://register?doctor=%3Cscript%3E',
    'cuore://register?doctor=%E0%A4%A',
    '',
    null,
  ])('rejects %s', url => {
    expect(parseDeepLink(url)).toBeNull();
  });
});

describe('queued until the user is on Home', () => {
  it('holds the link on Splash and opens it once the CuoreCare tab is mounted', () => {
    let state = { index: 0, routes: [{ name: 'Splash' }] };
    navigationRef.current = { isReady: () => true, getRootState: () => state };

    expect(handleDeepLinkUrl('https://cuore.health/app/consultation/apt_1')).toBe(true);
    expect(navigateFromNotification).not.toHaveBeenCalled();

    state = {
      index: 0,
      routes: [
        {
          name: 'Home',
          state: { routes: [{ name: 'Tabs', state: { routeNames: ['Today', 'CuoreCare'] } }] },
        },
      ],
    };
    onNavigationStateChange();
    expect(navigateFromNotification).toHaveBeenCalledWith(navigationRef, 'AppointmentDetails', {
      appointmentId: 'apt_1',
    });
  });
});

describe("a doctor's QR", () => {
  const open = (route, nav) => {
    navigationRef.current = { isReady: () => true, navigate: nav, getRootState: () => ({ index: 0, routes: [{ name: route }] }) };
    onNavigationStateChange();
  };

  it('waits on Splash, then opens sign-up with the code filled in', () => {
    const nav = jest.fn();
    open('Splash', nav);
    handleDeepLinkUrl('cuore://register?doctor=TEST01');
    expect(nav).not.toHaveBeenCalled();
    open('Login', nav);
    expect(nav).toHaveBeenCalledWith('NewAccount', { doctorCode: 'TEST01' });
    open('Login', nav);
    expect(nav).toHaveBeenCalledTimes(1);
  });

  it('opens "Your Doctor" for somebody already signed in', () => {
    const nav = jest.fn();
    open('Home', nav);
    handleDeepLinkUrl('cuore://register?doctor=TEST01');
    expect(nav.mock.calls[0][1].params.params).toMatchObject({ screen: 'EditDoctor', params: { doctorCode: 'TEST01' } });
  });
});
