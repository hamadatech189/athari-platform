import Link from 'next/link';
import {EditionStatus} from '@athari/shared/edition-status';
export default function NotFound(){return <EditionStatus code="404" title="الصفحة غير موجودة" description="ربما تغيّر عنوان الصفحة أو لم تعد متاحة. يمكنك العودة إلى الصفحة الرئيسية."><Link href="/" className="ath-ui-button ath-ui-button--primary">العودة إلى البداية</Link></EditionStatus>;}
