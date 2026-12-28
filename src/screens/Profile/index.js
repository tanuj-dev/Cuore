import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  RefreshControl,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { hp, wp, Images } from '../../utilities';
import { useDispatch, useSelector } from 'react-redux';
import { logoutUser } from '../../redux/Auth/authThunk';
import {
  SafeAreaView,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { getProfile } from '../../redux/slices';
import { getCuoreCareStatus } from '../../redux/CuoreCare/thunks';
import { useCustomAlert } from '../../hooks/useCustomAlert';
import { getNativeAppVersion } from '../../utilities/Constants';
import { IAP_ALL_ACCESS_PRODUCT_IDS } from '../../utilities/iapPlans';
import SubscriptionExpiringModal from '../../components/SubscriptionExpiringModal';
import { getApiCall, putApiCall } from '../../utilities/Services';
import HealthDataModal from '../../components/HealthDataModal';
import {
  isPaymentEndDateToday,
  navigateToCheckoutFromTabs,
} from '../../utilities/subscriptionExpiry';
import LinearGradient from 'react-native-linear-gradient';
import HeroDiscs from '../../components/ui/HeroDiscs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Pencil,
  ChevronRight,
  HeartHandshake,
  HeartPulse,
  Stethoscope,
  FolderHeart,
  Users,
  Watch,
  Activity,
  Trash2,
  Headset,
  Crown,
  Share2,
  FileText,
  LogOut,
} from 'lucide-react-native';
import { useLightStatusBar } from '../../hooks/useLightStatusBar';
import { useTabBarSpace } from '../../hooks/useTabBarSpace';

const profileOptions = [
  {
    title: 'Caregiver',
    icon: HeartHandshake,
    section: 'ACCOUNT & PRIVACY',
  },
  {
    title: 'Doctor',

    icon: Stethoscope,
    section: 'ACCOUNT & PRIVACY',
  },
  {
    title: 'Labs and Vitals',
    icon: HeartPulse,
    section: 'ACCOUNT & PRIVACY',
  },
  {
    title: 'Health Records',
    icon: FolderHeart,
    section: 'ACCOUNT & PRIVACY',
  },
  {
    /* Family members (dependants) — a child or elderly parent who needs consultations but has
     * no phone of their own. Reuses the existing person icon rather than adding an asset.
     *
     * Switching profiles lives on this screen (it was briefly titled "Family Members & Swap
     * User"; renamed back on client request, Oct 2026). The row also shows who the app is
     * currently acting as — see renderSection below. */
    title: 'Family Members',
    icon: Users,
    section: 'ACCOUNT & PRIVACY',
  },
  {
    title: 'Connected Health Sources',
    icon: Watch,
    section: 'ACCOUNT & PRIVACY',
  },
  {
    title: 'Health Data',
    icon: Activity,
    section: 'ACCOUNT & PRIVACY',
  },

  {
    title: 'Delete Account',
    icon: Trash2,
    section: 'GENERAL',
  },
  {
    title: 'Support',
    icon: Headset,
    section: 'GENERAL',
  },
  {
    title: 'Subscription',
    icon: Crown,
    section: 'GENERAL',
  },
  {
    // Lets a patient withdraw record sharing after granting it at their first upload.
    title: 'Record Sharing',
    icon: Share2,
    section: 'GENERAL',
  },
  {
    title: 'Terms and Conditions',
    icon: FileText,
    section: 'GENERAL',
  },
  {
    title: 'Logout',
    icon: LogOut,
    section: 'GENERAL',
  },
];

const Profile = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const tabSpace = useTabBarSpace();
  const dispatch = useDispatch();
  const { alert, AlertComponent } = useCustomAlert();
  // Group the options by section
  const role = useSelector(state => state.auth.role);
  /* Who the app is acting as, from the SAME slice the header chip writes to
     (redux/Dependants/slice.js). Read-only here — Profile announces the mode, the Family
     Members screen changes it. */
  const activeProfileId = useSelector(state => state.dependants?.activeProfileId) || null;
  const dependantList = useSelector(state => state.dependants?.items) || [];
  const activeProfileName = activeProfileId
    ? dependantList.find(d => String(d.dependantId) === String(activeProfileId))?.name || 'a family member'
    : '';
  const isCaregiver = role === 'caregiver';
  const [refreshing, setRefreshing] = useState(false);
  const [showWebViewModal, setShowWebViewModal] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  // Record-sharing consent. Server-held, so it follows the account rather than the device.
  const [showRecordSharing, setShowRecordSharing] = useState(false);
  const [recordConsent, setRecordConsent] = useState({ granted: false, loaded: false });
  const [savingRecordConsent, setSavingRecordConsent] = useState(false);
  const [showHealthDataModal, setShowHealthDataModal] = useState(false);
  const [webViewUrl, setWebViewUrl] = useState('');
  const [isWebViewLoading, setIsWebViewLoading] = useState(false);
  const [subscriptionExpiryVisible, setSubscriptionExpiryVisible] =
    useState(false);
  const subscriptionExpiryShownRef = useRef(false);

  // Record-sharing consent: read on modal open, toggle grants/revokes. Same server-held
  // flag as the one-time prompt in HealthRecords, so both screens stay in sync.
  const loadRecordConsent = async () => {
    try {
      const res = await getApiCall('/api/health-records/consent', '');
      if (res?.status === 200 && res.data?.consent) {
        setRecordConsent({ ...res.data.consent, loaded: true });
        return;
      }
      setRecordConsent(c => ({ ...c, loaded: true }));
    } catch (_) {
      setRecordConsent(c => ({ ...c, loaded: true }));
    }
  };

  const toggleRecordConsent = async granted => {
    setSavingRecordConsent(true);
    try {
      const res = await putApiCall('/api/health-records/consent', { granted });
      if (res?.status === 200 && res.data?.consent) {
        setRecordConsent({ ...res.data.consent, loaded: true });
        return;
      }
      alert('Could not save', 'Please try again.');
    } catch (_) {
      alert('Could not save', 'Please try again.');
    } finally {
      setSavingRecordConsent(false);
    }
  };

  // Filter out items that caregivers shouldn't see
  const filteredOptions = profileOptions.filter(item => {
    if (isCaregiver) {
      // A caregiver views someone else's record. Connecting their own phone's health data
      // to that account would attribute the caregiver's steps and sleep to the patient.
      return (
        item.title !== 'Delete Account' &&
        item.title !== 'Connected Health Sources'
      );
    }
    return true;
  });

  const groupedSections = filteredOptions.reduce((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  const routeMap = {
    Caregiver: 'EditCaregiver',
    Doctor: 'EditDoctor',
    'Labs and Vitals': 'LabsVitals',
    'Health Records': 'HealthRecords',
    'Family Members': 'FamilyMembers',
    'Connected Health Sources': 'ConnectedHealth',
    // Opens a modal rather than navigating; intercepted in the row handler below.
    'Health Data': 'HealthDataModal',
    'Delete Account': 'DeleteAccount',
    Support: 'Support',
    Subscription: 'SubscriptionDetails',
    'Record Sharing': 'RecordSharingModal',
    'Terms and Conditions': 'TermsAndConditions',
    // Logout: 'Login', // Typically, logout wouldn't navigate to a screen

    // Add more mappings if needed
  };

  const renderSection = (sectionTitle, items) => (
    <View style={styles.sectionContainer} key={sectionTitle}>
      <Text style={styles.sectionHeader}>{sectionTitle}</Text>

      {items.map((item, index) => (
        <TouchableOpacity
          onPress={() => {
            const route = routeMap[item.title]; // Corrected here

            if (route) {
              if (route === 'SubscriptionDetails') {
                setShowSubscriptionModal(true);
                return;
              }
              if (route === 'TermsAndConditions') {
                setWebViewUrl('https://cuore.health/terms');
                setShowWebViewModal(true);
                return;
              }
              if (route === 'HealthDataModal') {
                setShowHealthDataModal(true);
                return;
              }
              if (route === 'RecordSharingModal') {
                loadRecordConsent();
                setShowRecordSharing(true);
                return;
              }

              // Alert.alert(route);
              navigation.navigate(route);
            } else {
              handleLogout();
            }
          }}
          key={index}
          style={[
            styles.item,
            index === items.length - 1 ? styles.itemLast : null,
          ]}
        >
          <View
            style={[
              styles.itemIconTile,
              {
                backgroundColor:
                  item.title === 'Logout' || item.title === 'Delete Account'
                    ? '#FFE4E6'
                    : '#DBEAFE',
              },
            ]}
          >
            <item.icon
              size={19}
              color={
                item.title === 'Logout' || item.title === 'Delete Account'
                  ? '#BE123C'
                  : '#1E64AC'
              }
            />
          </View>
          <View style={styles.itemTextWrap}>
            <Text
              style={[
                styles.itemText,
                {
                  color: item.title === 'Logout' ? '#BE123C' : '#0F172A',
                },
              ]}
            >
              {item?.title}
            </Text>
            {/* Acting as somebody else is a mode, and Profile is where a user comes to ask
                "who am I signed in as". Shown only while it is true. */}
            {item.title === 'Family Members' && !!activeProfileName && (
              <Text style={styles.itemSubText} numberOfLines={1}>
                {`Using the app as ${activeProfileName}`}
              </Text>
            )}
          </View>
          <ChevronRight
            size={18}
            color={item.title === 'Logout' ? '#EF4444' : '#94A3B8'}
          />
        </TouchableOpacity>
      ))}
      {sectionTitle === 'GENERAL' ? (
        <View style={styles.appVersionWrap}>
          <Text
            style={styles.appVersionText}
            accessibilityLabel={`App version ${getNativeAppVersion()} on ${Platform.OS}`}
          >
            {`${Platform.OS === 'ios' ? 'iOS' : 'Android'} app · v${getNativeAppVersion()}`}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const handleLogout = async () => {
    alert('Logout', 'Are you sure you want to logout?', [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          console.log('LOGOUT CONFIRMED');
          await dispatch(logoutUser());
          // dispatch(resetCreateAccount());
          // Make sure we navigate on the root navigator, not just the Profile stack
          const rootNavigation = navigation.getParent()?.getParent();
          if (rootNavigation) {
            rootNavigation.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          } else {
            // Fallback: try a simple navigate which bubbles up
            navigation.navigate('Login');
          }
        },
      },
    ]);
  };
  const userID = useSelector(state => state?.auth?.userId);
  const userProfile = useSelector(state => state?.profile?.data?.data);
  const cuoreCareSub = useSelector(state => state?.cuoreCare?.subscription);
  // CuoreCare is the superset / effective tier — when it's active, the subscription card
  // reflects it (plan, dates) instead of the base premium record.
  const basePayment = userProfile?.payment || {};
  // Plans are named by billing period — same names the server sends as payment.planName.
  const CUORECARE_PLAN_LABELS = {
    monthly: 'Monthly Plan',
    quarterly: 'Quarterly Plan',
    annual: 'Annual Plan',
  };
  // An All Access subscriber carries plan 'annual' exactly like a legacy CuoreCare-annual
  // one, so the plan alone cannot name the card — the product id has to. Without this,
  // everyone on the single ₹359 plan would see "CuoreCare · 1 Year".
  const cuoreCarePlanLabel = sub =>
    IAP_ALL_ACCESS_PRODUCT_IDS.includes(sub?.productId)
      ? 'Annual Plan'
      : CUORECARE_PLAN_LABELS[sub?.plan] || 'Annual Plan';
  // The server now picks the entitlement actually in force (store receipt, CuoreCare/All
  // Access, web or free grant) and names it (payment.planName). Prefer that; the CuoreCare
  // status call is only a fallback for an older backend that does not send planName yet.
  //
  // The server already weighs the CuoreCare entitlement and fills in a start date when no
  // record kept one, so whenever it sends planName it is the single source of truth — even
  // for an expired plan. Mixing in the device's CuoreCare call is what used to produce a
  // card with a CuoreCare name but the base record's blank "Started".
  const payment = basePayment?.planName
    ? { ...basePayment, productId: basePayment.planName }
    : cuoreCareSub?.active
    ? {
        productId: cuoreCarePlanLabel(cuoreCareSub),
        status: 'active',
        startDate: cuoreCareSub.startDate,
        endDate: cuoreCareSub.expiryDate,
      }
    : basePayment;
  /* Free or Premium. The server decides (backend utils/subscriptionDisplay.js subscriptionTier);
   * the fallback is for a backend that does not send it yet. */
  const isPremiumPlan = payment?.tier
    ? payment.tier === 'premium'
    : String(payment?.status || '').toLowerCase() === 'active' &&
      payment?.productId !== 'Free Access';
  const canUpgrade = !isCaregiver && (payment?.canUpgrade ?? !isPremiumPlan);
  const toLabel = value =>
    value
      ? String(value)
          .replace(/_/g, ' ')
          .replace(/\b\w/g, c => c.toUpperCase())
      : 'N/A';
  const toDateLong = value =>
    value
      ? new Date(value).toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : '—';

  const subscriptionStatusKey = (payment?.status || '')
    .toString()
    .toLowerCase()
    .replace(/\s+/g, '_');
  const statusBadgeStyle =
    {
      active: { bg: '#DCFCE7', text: '#166534', border: '#BBF7D0' },
      trialing: { bg: '#E0F2FE', text: '#0369A1', border: '#BAE6FD' },
      expired: { bg: '#FEE2E2', text: '#B91C1C', border: '#FECACA' },
      cancelled: { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' },
      canceled: { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' },
      pending: { bg: '#FEF9C3', text: '#854D0E', border: '#FEF08A' },
    }[subscriptionStatusKey] || {
      bg: '#F1F5F9',
      text: '#475569',
      border: '#E2E8F0',
    };

  // A plan to describe, live or past. `status` alone is not one: it is "none" for a free user.
  const hasPlanRecord = Boolean(
    payment?.productId || payment?.startDate || payment?.endDate,
  );
  console.log('userProfile', userProfile);
  console.log('userID', userID);
  useEffect(() => {
    if (userID) {
      dispatch(getProfile(userID));
    }
    // Refresh the CuoreCare entitlement so the subscription card shows the right tier/dates.
    dispatch(getCuoreCareStatus());
  }, [userID, dispatch]);

  useEffect(() => {
    if (isCaregiver || subscriptionExpiryShownRef.current) return;
    const endDate = payment?.endDate;
    if (!isPaymentEndDateToday(endDate, payment?.startDate)) return;
    subscriptionExpiryShownRef.current = true;
    setSubscriptionExpiryVisible(true);
  }, [isCaregiver, payment?.endDate, payment?.startDate]);

  const handleSubscriptionUpdatePayment = useCallback(() => {
    setSubscriptionExpiryVisible(false);
    navigateToCheckoutFromTabs(navigation);
  }, [navigation]);

  const handleSubscriptionExpiryDismiss = useCallback(() => {
    setSubscriptionExpiryVisible(false);
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    if (userID) {
      dispatch(getProfile(userID)).then(() => setRefreshing(false));
    } else {
      setRefreshing(false);
    }
  };
  const userPhoto = (
    userProfile?.user?.photo_url || userProfile?.user?.photoUrl
  )?.trim();
  const userPhone = userProfile?.user?.phone || userProfile?.user?.mobile;

  return (
    <View style={styles.safeArea}>
      {AlertComponent}
      <SubscriptionExpiringModal
        visible={subscriptionExpiryVisible}
        onUpdatePayment={handleSubscriptionUpdatePayment}
        onDismiss={handleSubscriptionExpiryDismiss}
      />
      <ScrollView
        // Clears the frosted tab bar this list scrolls under.
        contentInset={{ bottom: tabSpace }}
        scrollIndicatorInsets={{ bottom: tabSpace }}
        // The hero paints under the status bar itself.
        contentInsetAdjustmentBehavior="never"
        refreshControl={
          <RefreshControl
            title="Pull to refresh"
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#1E64AC"
          />
        }
        style={styles.container}
      >
        <View style={styles.contentContainer}>
          {/* CuoreMD profile hero: the account at the top on the brand gradient. Tapping it
              edits the profile, as the old profile card did (not for a caregiver). */}
          <TouchableOpacity
            disabled={role === 'caregiver'}
            onPress={() => navigation.navigate('EditProfile')}
            activeOpacity={0.9}
            style={[styles.hero, { paddingTop: insets.top + hp(2.5) }]}
          >
            <LinearGradient
              colors={['#1E3A8A', '#1E64AC']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <HeroDiscs />
            {/* Photo, name and edit in one row keeps the header short. */}
            <View style={styles.heroRow}>
              <Image
                key={userPhoto || 'default'}
                source={userPhoto ? { uri: userPhoto } : Images.UNCLE}
                style={styles.profileImage}
              />
              <View style={styles.nameWrapper}>
                <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">
                  {userProfile?.user?.display_name}
                </Text>
                {!!userPhone && (
                  <Text style={styles.phone} numberOfLines={1}>
                    {userPhone}
                  </Text>
                )}
              </View>
              {role !== 'caregiver' && (
                <View
                  style={styles.editButton}
                  accessibilityLabel="Edit profile"
                >
                  <Pencil size={18} color="#FFFFFF" />
                </View>
              )}
            </View>
          </TouchableOpacity>
          <View style={styles.paddingContainer}>
            {/* Render sections */}
            {Object.entries(groupedSections).map(([sectionTitle, items]) =>
              renderSection(sectionTitle, items),
            )}
            {/* <TouchableOpacity
            onPress={async () => {
              console.log('Logging out...');
           
            }}
          >
            <Text>login</Text>
          </TouchableOpacity> */}
          </View>
        </View>
      </ScrollView>

      {/* Synced Apple Health / Health Connect readings */}
      <HealthDataModal
        visible={showHealthDataModal}
        onClose={() => setShowHealthDataModal(false)}
      />

      {/* Record sharing — grant or withdraw. Withdrawing hides uploads from doctors on the
          server (utils/recordConsent.js); nothing is deleted and the patient keeps them. */}
      <Modal
        visible={showRecordSharing}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRecordSharing(false)}
      >
        <View style={styles.consentBackdrop}>
          <View style={styles.consentCard}>
            <Text style={styles.consentTitle}>Record sharing</Text>
            <Text style={styles.consentBody}>
              {recordConsent.granted
                ? 'Your uploaded records are visible to the doctor treating you.'
                : 'Your uploaded records are hidden from doctors. You can still see them yourself.'}
            </Text>
            <Text style={styles.consentNote}>
              Turning this off never deletes anything. Prescriptions and case sheets your
              doctor issued stay in their own records either way.
            </Text>
            <View style={styles.consentActions}>
              <TouchableOpacity onPress={() => setShowRecordSharing(false)} style={styles.consentCancel}>
                <Text style={styles.consentCancelText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => toggleRecordConsent(!recordConsent.granted)}
                disabled={savingRecordConsent || !recordConsent.loaded}
                style={[
                  styles.consentAgree,
                  recordConsent.granted && styles.consentRevoke,
                  (savingRecordConsent || !recordConsent.loaded) && { opacity: 0.6 },
                ]}
              >
                {savingRecordConsent ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.consentAgreeText}>
                    {recordConsent.granted ? 'Stop sharing' : 'Share my records'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Subscription Modal */}
      <Modal
        visible={showSubscriptionModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowSubscriptionModal(false)}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.webViewContainer} edges={['top', 'bottom']}>
            <View style={styles.webViewHeader}>
              <Text style={styles.webViewTitle}>Subscription</Text>
              <TouchableOpacity
                onPress={() => setShowSubscriptionModal(false)}
                style={styles.closeButton}
              >
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.subscriptionScroll}
              contentContainerStyle={styles.subscriptionScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.subscriptionHero}>
                <Text style={styles.subscriptionHeroLabel}>Your plan</Text>
                <Text style={styles.subscriptionPlanName} numberOfLines={2}>
                  {isPremiumPlan ? 'Premium' : 'Free'}
                </Text>
                {hasPlanRecord ? (
                  <View
                    style={[
                      styles.subscriptionStatusPill,
                      {
                        backgroundColor: statusBadgeStyle.bg,
                        borderColor: statusBadgeStyle.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.subscriptionStatusDot,
                        { backgroundColor: statusBadgeStyle.text },
                      ]}
                    />
                    <Text
                      style={[
                        styles.subscriptionStatusText,
                        { color: statusBadgeStyle.text },
                      ]}
                    >
                      {toLabel(payment?.status)}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.subscriptionHeroHint}>
                    {isPremiumPlan
                      ? 'Your plan is active.'
                      : 'Upgrade to Premium to unlock everything in Cuore.'}
                  </Text>
                )}
              </View>

              {hasPlanRecord ? (
                <View style={styles.subscriptionDetailsCard}>
                  <Text style={styles.subscriptionDetailsHeading}>
                    Billing details
                  </Text>
                  <View style={styles.subscriptionDivider} />
                  <View style={styles.subscriptionDetailRow}>
                    <Text style={styles.subscriptionDetailLabel}>Plan</Text>
                    <Text style={styles.subscriptionDetailValue}>
                      {toLabel(payment?.productId)}
                    </Text>
                  </View>
                  <View style={styles.subscriptionDetailRow}>
                    <Text style={styles.subscriptionDetailLabel}>Started</Text>
                    <Text style={styles.subscriptionDetailValue}>
                      {toDateLong(payment?.startDate)}
                    </Text>
                  </View>
                  <View style={styles.subscriptionDetailRowLast}>
                    <Text style={styles.subscriptionDetailLabel}>Renews / ends</Text>
                    <Text style={styles.subscriptionDetailValue}>
                      {toDateLong(payment?.endDate)}
                    </Text>
                  </View>
                </View>
              ) : null}

              {canUpgrade ? (
                <TouchableOpacity
                  style={styles.upgradeButton}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  onPress={() => {
                    // The sheet has to be gone before the checkout screen opens under it.
                    setShowSubscriptionModal(false);
                    navigateToCheckoutFromTabs(navigation);
                  }}
                >
                  <Crown size={hp(2.2)} color="#FFFFFF" />
                  <Text style={styles.upgradeButtonText}>Upgrade to Premium</Text>
                </TouchableOpacity>
              ) : null}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {/* WebView Modal for Terms and Conditions */}
      <Modal
        visible={showWebViewModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowWebViewModal(false)}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.webViewContainer} edges={['top', 'bottom']}>
            <View style={styles.webViewHeader}>
              <Text style={styles.webViewTitle}>Terms and Conditions</Text>
              <TouchableOpacity
                onPress={() => setShowWebViewModal(false)}
                style={styles.closeButton}
              >
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
            {isWebViewLoading && (
              <ActivityIndicator
                size="large"
                color="#1E64AC"
                style={styles.webViewLoader}
              />
            )}
            <WebView
              source={{ uri: webViewUrl }}
              onLoadStart={() => setIsWebViewLoading(true)}
              onLoadEnd={() => setIsWebViewLoading(false)}
              style={styles.webView}
            />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },

  headerSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: hp(2),
    paddingVertical: hp(2),
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    alignItems: 'flex-start',
  },
  container: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },

  contentContainer: {
    backgroundColor: '#F4F7FB',
  },

  paddingContainer: {
    padding: wp(4),
  },
  logo: {
    resizeMode: 'contain',
    width: wp(20),
    height: hp(3),
  },
  hero: {
    paddingHorizontal: wp(5),
    paddingBottom: hp(3),
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  phone: {
    fontFamily: 'Poppins-Regular',
    fontSize: 13.5,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  editButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },

  profileImage: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: '#E2E8F0',
  },

  nameWrapper: {
    flex: 1,
    minWidth: 0,
    marginLeft: wp(3.5),
    marginRight: 12,
    justifyContent: 'center',
  },
  name: {
    fontFamily: 'Poppins-Bold',
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },

  profileArrow: {
    resizeMode: 'contain',
    width: wp(5),
    height: wp(5),
    tintColor: '#64748B',
    flexShrink: 0,
  },
  sectionContainer: {
    marginBottom: hp(2.5),
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },

  sectionHeader: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: '#64748B',
    marginTop: hp(1),
    marginBottom: hp(1),
    marginLeft: wp(4),
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  item: {
    backgroundColor: '#FFFFFF',
    paddingVertical: hp(1.8),
    paddingHorizontal: wp(4),
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
  },
  itemLast: {
    borderBottomWidth: 0,
  },
  appVersionWrap: {
    paddingVertical: hp(1.6),
    paddingHorizontal: wp(4),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  appVersionText: {
    textAlign: 'center',
    fontFamily: 'Poppins-Regular',
    fontSize: 12,
    color: '#94A3B8',
    letterSpacing: 0.2,
  },
  itemIconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // The label and its optional subtitle share the row's flexible column; `itemText` keeps its
  // own styling so every other row looks exactly as it did.
  itemTextWrap: { flex: 1, marginLeft: wp(3.5), minWidth: 0 },
  itemText: {
    fontSize: 15,
    fontFamily: 'Poppins-Medium',
    color: '#1E293B',
    letterSpacing: -0.2,
  },
  itemSubText: {
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: '#1E64AC',
    marginTop: 2,
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  webViewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp(4),
    paddingVertical: hp(2),
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    ...Platform.select({
      android: { elevation: 0.5 },
      ios: { elevation: 2 },
    }),
  },
  webViewTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 18,
    color: '#1E293B',
    flex: 1,
    letterSpacing: -0.3,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 22,
    fontFamily: 'Poppins-Regular',
    color: '#475569',
  },
  webView: {
    flex: 1,
  },
  webViewLoader: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -20,
    marginTop: -20,
    zIndex: 1,
  },
  consentBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', paddingHorizontal: wp(6) },
  consentCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: wp(5) },
  consentTitle: { fontSize: hp(2), fontWeight: '700', color: '#0F172A', marginBottom: hp(1) },
  consentBody: { fontSize: hp(1.65), color: '#334155', lineHeight: hp(2.3), marginBottom: hp(1) },
  consentNote: { fontSize: hp(1.5), color: '#64748B', lineHeight: hp(2.1) },
  consentActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: hp(1.5) },
  consentCancel: { paddingVertical: hp(1.2), paddingHorizontal: wp(4) },
  consentCancelText: { color: '#64748B', fontSize: hp(1.7), fontWeight: '600' },
  consentAgree: { backgroundColor: '#1E64AC', borderRadius: 10, paddingVertical: hp(1.2), paddingHorizontal: wp(5), minWidth: wp(34), alignItems: 'center' },
  consentRevoke: { backgroundColor: '#DC2626' },
  consentAgreeText: { color: '#FFFFFF', fontSize: hp(1.7), fontWeight: '700' },
  subscriptionScroll: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  subscriptionScrollContent: {
    paddingBottom: hp(4),
    paddingTop: hp(1),
  },
  subscriptionHero: {
    marginHorizontal: wp(4),
    marginBottom: hp(2),
    paddingVertical: hp(3),
    paddingHorizontal: wp(5),
    borderRadius: 20,
    backgroundColor: '#1E64AC',
    shadowColor: '#1E64AC',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 20,
    elevation: 8,
  },
  subscriptionHeroLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: hp(0.6),
  },
  subscriptionPlanName: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
    lineHeight: 30,
    marginBottom: hp(1.5),
  },
  subscriptionHeroHint: {
    fontFamily: 'Poppins-Regular',
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    lineHeight: 21,
  },
  subscriptionStatusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp(0.65),
    paddingHorizontal: wp(3.5),
    borderRadius: 999,
    borderWidth: 1,
  },
  subscriptionStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: wp(2),
  },
  subscriptionStatusText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    letterSpacing: 0.2,
  },
  subscriptionDetailsCard: {
    marginHorizontal: wp(4),
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: hp(2),
    paddingHorizontal: wp(4),
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  upgradeButton: {
    marginHorizontal: wp(4),
    marginTop: hp(2),
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#1E64AC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  upgradeButtonText: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 15,
    color: '#FFFFFF',
  },
  subscriptionDetailsHeading: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 15,
    color: '#1E293B',
    letterSpacing: -0.2,
  },
  subscriptionDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: hp(1.5),
  },
  subscriptionDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: hp(1.1),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  subscriptionDetailRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: hp(1.1),
  },
  subscriptionDetailLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: '#64748B',
  },
  subscriptionDetailValue: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 14,
    color: '#1E293B',
    maxWidth: '58%',
    textAlign: 'right',
  },
});

export default Profile;
