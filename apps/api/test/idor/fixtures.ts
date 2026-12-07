import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../../src/common/prisma/prisma.service';
import { PasswordService } from '../../src/modules/auth/password.service';
import { TEST_PASSWORD, Session, login } from '../helpers';

/** Everything the IDOR suite creates for ONE branch. Both sides get a full, identical set of records. */
export interface Side {
  key: 'A' | 'B';
  branchId: string;
  employeeId: string;
  userId: string;
  email: string;
  clientId: string;
  clientContactId: string;
  vendorId: string;
  vendorContactId: string;
  vendorUserId: string;
  vendorMobile: string;
  vehicleId: string;
  ownFleetVehicleId: string;
  driverId: string;
  enquiryId: string;
  enquiryLineId: string;
  enquiryNumber: string;
  enquiryRecipientId: string;
  placementId: string;
  placementNumber: string;
  allocationId: string;
  placementRecipientId: string;
  placementTokenId: string;
  quoteId: string;
  taskId: string;
  followUpId: string;
  emailAccountId: string;
  emailThreadId: string;
  emailMessageId: string;
  emailAttachmentId: string;
  waConversationId: string;
  waMessageId: string;
  rateDraftId: string;
  blacklistId: string;
  approvalId: string;
  messageId: string;
  announcementId: string;
  documentId: string;
  notificationId: string;
  deviceRowId: string;
  delegationId: string;
  reportScheduleId: string;
  importBatchId: string;
  quoteImportId: string;
  rateImportId: string;
  escalationTaskId: string;
  messageTemplateId: string;
  quickReplyId: string;
  helpVideoId: string;
  legacySyncLogId: string;
  webhookEventId: string;
  auditId: string;
  scorecardVendorId: string;
  regionId: string;
  zoneId: string;
  aiRequestId: string;
}

export interface Fixtures {
  sfx: string;
  A: Side;
  B: Side;
  /** Reference data owned by the suite (not scoped, shared by both sides). */
  routeId: string;
  vehicleTypeId: string;
  locationId: string;
  reasonId: string;
  zoneId: string;
  regionId: string;
  /** Staff users: probe = every permission, scoped to one branch; noPerm = no permission at all. */
  probeA: Session;
  probeB: Session;
  noPerm: Session;
  /** Role-based staff in branch A, for the confidential-field checks. */
  ops: Session;
  mkt: Session;
  fin: Session;
  /** Seeded Branch Manager role in branch B (approver roles are role-code based, so the probe role is not one). */
  bmB: Session;
  vendorA: Session;
  vendorB: Session;
  /** Snapshot targets: [prisma delegate, id] of every row an out-of-scope write must not touch. */
  rows: [string, string][];
  createdRoleIds: string[];
  createdUserIds: string[];
  createdBranchIds: string[];
  createdEmployeeIds: string[];
  designationId: string;
  phoneRowId: string;
  originLocationId: string;
  destLocationId: string;
}

const hours = (n: number) => new Date(Date.now() + n * 3_600_000);

/** Docker's port relay on this machine drops connections now and then: retry transient connect errors. */
export async function retry<T>(fn: () => Promise<T>, attempts = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (
        i >= attempts ||
        !/P1001|P1002|ECONNRESET|Can't reach database|Connection terminated/.test(String(e))
      )
        throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

export async function buildFixtures(app: INestApplication): Promise<Fixtures> {
  const prisma = app.get(PrismaService);
  const pw = await app.get(PasswordService).hash(TEST_PASSWORD);
  const sfx = randomBytes(3).toString('hex');
  const rows: [string, string][] = [];
  const reg = (model: string, id: string) => {
    rows.push([model, id]);
    return id;
  };
  const num = () => `9${Math.floor(100000000 + Math.random() * 899999999)}`.padEnd(10, '1');

  // ---- geography: two fresh branches in two different zones/regions ----
  const zoneWest = await prisma.zone.findFirstOrThrow({ where: { code: 'WEST' } });
  const zoneNorth = await prisma.zone.findFirstOrThrow({ where: { code: 'NORTH' } });
  const regionWest = await prisma.region.findFirstOrThrow({ where: { code: 'MUM-R' } });
  const regionNorth = await prisma.region.findFirstOrThrow({ where: { code: 'DEL-R' } });
  const branchA = await prisma.branch.create({
    data: { code: `IA${sfx}`, name: `IDOR A ${sfx}`, regionId: regionWest.id, zoneId: zoneWest.id },
  });
  const branchB = await prisma.branch.create({
    data: {
      code: `IB${sfx}`,
      name: `IDOR B ${sfx}`,
      regionId: regionNorth.id,
      zoneId: zoneNorth.id,
    },
  });
  const ops = await prisma.vertical.findFirstOrThrow({ where: { code: 'OPERATIONS' } });
  const level = await prisma.level.findFirstOrThrow({ where: { rank: 9 } });
  const designation = await prisma.designation.create({
    data: { name: `IDOR exec ${sfx}`, levelId: level.id, verticalId: ops.id },
  });

  // ---- reference data ----
  const origin = await prisma.location.create({
    data: { name: `IdorOrigin${sfx}`, state: 'Maharashtra' },
  });
  const dest = await prisma.location.create({ data: { name: `IdorDest${sfx}`, state: 'Gujarat' } });
  const route = await prisma.route.create({
    data: { originId: origin.id, destinationId: dest.id },
  });
  const vehicleType = await prisma.vehicleType.create({
    data: { category: 'OPEN', name: `IdorTruck${sfx}` },
  });
  const reason = await prisma.reasonCode.create({
    data: { type: 'BLACKLIST', code: `IDOR_${sfx}`, label: `Idor reason ${sfx}` },
  });
  const phone = await prisma.waPhoneNumber.upsert({
    where: { phoneNumberId: `idor${sfx}` },
    create: { phoneNumberId: `idor${sfx}` },
    update: {},
  });

  // ---- roles ----
  const permissions = await prisma.permission.findMany({ select: { id: true } });
  const groups = await prisma.fieldGroup.findMany({ select: { id: true } });
  const probeRole = await prisma.role.create({
    data: {
      code: `IDOR_PROBE_${sfx}`,
      name: `IDOR probe ${sfx}`,
      dataScope: 'BRANCH',
      rolePermissions: { create: permissions.map((p) => ({ permissionId: p.id })) },
      roleFieldGroups: { create: groups.map((g) => ({ fieldGroupId: g.id })) },
    },
  });
  const nonePermRole = await prisma.role.create({
    data: { code: `IDOR_NONE_${sfx}`, name: `IDOR none ${sfx}`, dataScope: 'BRANCH' },
  });
  const createdUserIds: string[] = [];
  const createdEmployeeIds: string[] = [];

  async function staff(
    tag: string,
    branchId: string,
    roleIds: string[],
    scopeType: 'BRANCH' | 'COMPANY' = 'BRANCH',
  ) {
    const email = `idor-${tag}-${sfx}@atol.test`;
    const employee = await prisma.employee.create({
      data: {
        name: `IDOR ${tag} ${sfx}`,
        mobile: num(),
        email,
        verticalId: ops.id,
        designationId: designation.id,
        scopeType,
        scopeId: scopeType === 'BRANCH' ? branchId : null,
        homeBranchId: branchId,
      },
    });
    const user = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: employee.id,
        email,
        mobile: num(),
        passwordHash: pw,
        userRoles: { create: roleIds.map((roleId) => ({ roleId })) },
      },
    });
    createdUserIds.push(user.id);
    createdEmployeeIds.push(employee.id);
    return { employeeId: employee.id, userId: user.id, email };
  }
  const roleId = async (code: string) =>
    (await prisma.role.findUniqueOrThrow({ where: { code } })).id;

  const sA = await staff('a', branchA.id, [probeRole.id]);
  const sB = await staff('b', branchB.id, [probeRole.id]);
  const sNone = await staff('none', branchA.id, [nonePermRole.id]);
  const sOps = await staff('ops', branchA.id, [await roleId('OPS_EXEC')]);
  const sMkt = await staff('mkt', branchA.id, [await roleId('MKT_EXEC')]);
  const sFin = await staff('fin', branchA.id, [await roleId('FIN_EXEC')]);
  const sBmB = await staff('bmb', branchB.id, [await roleId('BRANCH_MANAGER')]);
  const vendorRoleId = await roleId('VENDOR');

  async function side(
    key: 'A' | 'B',
    branch: { id: string; regionId: string; zoneId: string },
    s: typeof sA,
  ): Promise<Side> {
    const k = `${key}${sfx}`;
    const client = await prisma.client.create({
      data: {
        name: `IDOR client ${k}`,
        accountOwnerId: s.employeeId,
        outstandingPaise: 12_345_600n,
      },
    });
    const contact = await prisma.clientContact.create({
      data: { clientId: client.id, name: `IDOR contact ${k}` },
    });
    const vendor = await prisma.vendor.create({
      data: {
        type: 'BROKER',
        firm: `IDOR vendor ${k}`,
        status: 'ACTIVE',
        appStatus: 'ACTIVE',
        onboardingBranchId: branch.id,
      },
    });
    const vendorMobile = `91${num()}`;
    const vendorContact = await prisma.vendorContact.create({
      data: {
        vendorId: vendor.id,
        name: `IDOR owner ${k}`,
        mobile: vendorMobile,
        whatsapp: vendorMobile,
        isPrimary: true,
      },
    });
    const vendorUser = await prisma.user.create({
      data: {
        type: 'VENDOR',
        vendorContactId: vendorContact.id,
        mobile: vendorMobile,
        language: 'EN',
        userRoles: { create: [{ roleId: vendorRoleId }] },
      },
    });
    createdUserIds.push(vendorUser.id);
    await prisma.vendorRoute.create({
      data: { vendorId: vendor.id, routeId: route.id, vehicleTypeIds: [vehicleType.id] },
    });
    const vehicle = await prisma.vehicle.create({
      data: {
        regNo: `MH${num().slice(0, 8)}`.slice(0, 15),
        vehicleTypeId: vehicleType.id,
        ownerVendorId: vendor.id,
        homeBranchId: branch.id,
      },
    });
    const ownFleet = await prisma.vehicle.create({
      data: {
        regNo: `GJ${num().slice(0, 8)}`.slice(0, 15),
        vehicleTypeId: vehicleType.id,
        isOwnFleet: true,
        homeBranchId: branch.id,
      },
    });
    const driver = await prisma.driver.create({
      data: {
        name: `IDOR driver ${k}`,
        mobile: num(),
        vendorId: vendor.id,
        homeBranchId: branch.id,
      },
    });

    const enquiry = await prisma.enquiry.create({
      data: {
        number: `IDE${k}`,
        type: 'SINGLE',
        clientId: client.id,
        branchId: branch.id,
        ownerId: s.employeeId,
        status: 'POSTED',
        postedAt: new Date(),
        quoteDeadlineAt: hours(6),
        clientRatePaise: 4_500_000n,
        internalRemarks: `internal ${k}`,
      },
    });
    const enquiryLine = await prisma.enquiryLine.create({
      data: {
        enquiryId: enquiry.id,
        lineNo: 1,
        routeId: route.id,
        vehicleTypeId: vehicleType.id,
        qty: 1,
      },
    });
    const enquiryRecipient = await prisma.requirementRecipient.create({
      data: { enquiryId: enquiry.id, kind: 'VENDOR', vendorId: vendor.id, channel: 'WHATSAPP' },
    });
    const placement = await prisma.placement.create({
      data: {
        number: `IDP${k}`,
        clientId: client.id,
        branchId: branch.id,
        ownerId: s.employeeId,
        routeId: route.id,
        vehicleTypeId: vehicleType.id,
        qtyRequired: 1,
        status: 'POSTED',
        postedAt: new Date(),
        quoteDeadlineAt: hours(6),
        deadlineAt: hours(12),
        loadingAt: hours(72),
        clientRatePaise: 5_500_000n,
        internalRemarks: `internal ${k}`,
      },
    });
    const placementRecipient = await prisma.requirementRecipient.create({
      data: { placementId: placement.id, kind: 'VENDOR', vendorId: vendor.id, channel: 'WHATSAPP' },
    });
    const quote = await prisma.quote.create({
      data: {
        placementId: placement.id,
        vendorId: vendor.id,
        ratePaise: 4_000_000n,
        source: 'APP',
      },
    });
    await prisma.quoteRevision.create({
      data: {
        quoteId: quote.id,
        revisionNo: 1,
        ratePaise: 4_000_000n,
        qtyAvailable: 1,
        availability: 'NOW',
        source: 'APP',
      },
    });
    const allocation = await prisma.placementAllocation.create({
      data: {
        placementId: placement.id,
        lineNo: 1,
        source: 'BROKER',
        vendorId: vendor.id,
        quoteId: quote.id,
        ratePaise: 4_000_000n,
        status: 'PENDING',
      },
    });
    const token = await prisma.placementToken.create({
      data: {
        placementId: placement.id,
        allocationId: allocation.id,
        tokenHash: randomBytes(32).toString('hex'),
        expiresAt: hours(48),
      },
    });
    const task = await prisma.task.create({
      data: {
        type: 'QUOTE_COLLECTION',
        placementId: placement.id,
        assigneeId: s.employeeId,
        branchId: branch.id,
        dueAt: hours(4),
        policy: {},
      },
    });
    const escTask = await prisma.task.create({
      data: {
        type: 'BRANCH_ACK',
        placementId: placement.id,
        assigneeId: s.employeeId,
        branchId: branch.id,
        dueAt: hours(4),
        policy: {},
        escalationLevel: 1,
      },
    });
    await prisma.taskEscalation.create({
      data: {
        taskId: escTask.id,
        level: 1,
        reason: 'MANUAL',
        targetEmployeeId: s.employeeId,
        jobId: `idor-${k}`,
      },
    });
    const followUp = await prisma.followUp.create({
      data: { ownerId: s.employeeId, clientId: client.id, kind: 'CALLBACK', dueAt: hours(24) },
    });

    // email
    const emailAccount = await prisma.emailAccount.create({
      data: {
        address: `idor-${k}@mail.test`,
        ownerEmployeeId: s.employeeId,
        branchId: branch.id,
        isShared: false,
        restricted: true,
      },
    });
    await prisma.emailAccountAccess.create({
      data: { accountId: emailAccount.id, employeeId: s.employeeId },
    });
    const thread = await prisma.emailThread.create({
      data: {
        accountId: emailAccount.id,
        threadKey: `idor-${k}`,
        subject: `IDOR thread ${k}`,
        assignedToId: s.employeeId,
        clientId: client.id,
        enquiryId: enquiry.id,
        lastMessageAt: new Date(),
        messageCount: 1,
        senderAddr: 'someone@client.test',
      },
    });
    const emailMessage = await prisma.emailMessage.create({
      data: {
        threadId: thread.id,
        accountId: emailAccount.id,
        providerMsgId: `idor-${k}`,
        messageIdHeader: `<idor-${k}@mail.test>`,
        direction: 'OUT',
        fromAddr: `idor-${k}@mail.test`,
        subject: `IDOR thread ${k}`,
        bodyText: 'draft body',
        occurredAt: new Date(),
        isDraft: true,
      },
    });
    const file = await prisma.fileObject.create({
      data: {
        kind: 'EMAIL_ATTACHMENT',
        storageKey: `idor/${k}/att.pdf`,
        fileName: 'att.pdf',
        mime: 'application/pdf',
        sizeBytes: 10n,
        sha256: randomBytes(32).toString('hex'),
      },
    });
    const attachment = await prisma.emailAttachment.create({
      data: {
        messageId: emailMessage.id,
        fileId: file.id,
        fileName: 'att.pdf',
        mime: 'application/pdf',
      },
    });

    // whatsapp
    const conv = await prisma.waConversation.create({
      data: {
        phoneNumberId: phone.phoneNumberId,
        contactPhone: vendorMobile,
        vendorId: vendor.id,
        vendorContactId: vendorContact.id,
        assignedToId: s.employeeId,
        branchId: branch.id,
        status: 'ASSIGNED',
        lastMessageAt: new Date(),
      },
    });
    const waMessage = await prisma.waMessage.create({
      data: {
        conversationId: conv.id,
        direction: 'IN',
        type: 'TEXT',
        body: 'rate 40000',
        timestamp: new Date(),
        providerMsgId: `wamid.idor${k}`,
      },
    });
    const rateDraft = await prisma.quoteDraft.create({
      data: {
        waMessageId: waMessage.id,
        conversationId: conv.id,
        vendorId: vendor.id,
        ratePaise: 4_000_000n,
        method: 'REGEX',
        confidence: 0.9,
      },
    });

    // blacklist (follows the requester's home branch)
    const blacklist = await prisma.blacklistEntry.create({
      data: {
        entityType: 'VENDOR',
        entityId: vendor.id,
        reasonId: reason.id,
        requestedById: s.employeeId,
        status: 'REQUESTED',
      },
    });

    // pending deadline-extension approval on this side's enquiry (follows the requirement's branch)
    const approval = await prisma.approvalRequest.create({
      data: {
        type: 'DEADLINE_EXTENSION',
        entityType: 'Enquiry',
        entityId: enquiry.id,
        requestedById: s.employeeId,
        reason: 'idor probe request',
        payload: { quoteDeadlineAt: new Date(Date.now() + 86_400_000 * 3).toISOString() },
      },
    });

    // messaging log, announcements, documents, notifications, devices
    const message = await prisma.message.create({
      data: {
        channel: 'WHATSAPP',
        recipientAddress: vendorMobile,
        idempotencyKey: `idor-${k}`,
        branchId: branch.id,
        entityType: 'placement',
        entityId: placement.id,
        status: 'SENT',
      },
    });
    const announcement = await prisma.announcement.create({
      data: {
        title: `IDOR ann ${k}`,
        body: 'body',
        audience: { branchIds: [branch.id] },
        branchId: branch.id,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        createdBy: s.userId,
      },
    });
    const docFile = await prisma.fileObject.create({
      data: {
        kind: 'VENDOR_DOC',
        storageKey: `idor/${k}/doc.pdf`,
        fileName: 'doc.pdf',
        mime: 'application/pdf',
        sizeBytes: 10n,
        sha256: randomBytes(32).toString('hex'),
      },
    });
    const document = await prisma.document.create({
      data: {
        fileId: docFile.id,
        docType: 'RC',
        title: `IDOR doc ${k}`,
        vendorId: vendor.id,
        branchId: branch.id,
        ownerEmployeeId: s.employeeId,
        uploadedById: s.userId,
      },
    });
    const notification = await prisma.notification.create({
      data: { userId: s.userId, type: 'IDOR', titleKey: 'idor.title', requiresAck: true },
    });
    const device = await prisma.device.create({
      data: { userId: s.userId, deviceId: `idor-dev-${k}`, platform: 'WEB' },
    });
    const delegate = await prisma.employee.findFirstOrThrow({
      where: { id: { not: s.employeeId } },
    });
    const delegation = await prisma.delegation.create({
      data: {
        employeeId: s.employeeId,
        delegateId: delegate.id,
        fromAt: hours(-1),
        toAt: hours(48),
      },
    });
    const schedule = await prisma.reportSchedule.create({
      data: {
        name: `IDOR sched ${k}`,
        report: 'enquiries',
        cron: '0 8 * * *',
        recipients: ['x@atol.test'],
        ownerId: s.employeeId,
        isActive: false,
        createdBy: s.userId,
      },
    });
    const impFile = await prisma.fileObject.create({
      data: {
        kind: 'IMPORT',
        storageKey: `idor/${k}/imp.xlsx`,
        fileName: 'imp.xlsx',
        mime: 'application/vnd.ms-excel',
        sizeBytes: 10n,
        sha256: randomBytes(32).toString('hex'),
      },
    });
    const importBatch = await prisma.importBatch.create({
      data: { type: 'CLIENTS', fileId: impFile.id, uploadedById: s.userId },
    });
    const qImpFile = await prisma.fileObject.create({
      data: {
        kind: 'IMPORT',
        storageKey: `idor/${k}/qimp.xlsx`,
        fileName: 'qimp.xlsx',
        mime: 'application/vnd.ms-excel',
        sizeBytes: 10n,
        sha256: randomBytes(32).toString('hex'),
      },
    });
    const quoteImport = await prisma.importBatch.create({
      data: { type: 'QUOTES', fileId: qImpFile.id, uploadedById: s.userId, createdBy: s.userId },
    });
    const rateImport = await prisma.importBatch.create({
      data: { type: 'RATES', fileId: qImpFile.id, uploadedById: s.userId, createdBy: s.userId },
    });
    const template = await prisma.messageTemplate.create({
      data: {
        code: `idor_${key.toLowerCase()}_${sfx}`,
        language: 'EN',
        category: 'UTILITY',
        body: 'Hello {{1}}',
      },
    });
    const quick = await prisma.quickReply.create({
      data: { code: `idor_${key.toLowerCase()}_${sfx}`, language: 'EN', title: 'T', body: 'B' },
    });
    const video = await prisma.helpVideo.create({
      data: { screenKey: `idor.${key}.${sfx}`, language: 'EN', title: `IDOR video ${k}` },
    });
    const sync = await prisma.legacySyncLog.create({
      data: { direction: 'INBOUND', mode: 'API', entity: 'client', status: 'FAILED' },
    });
    const webhook = await prisma.webhookEvent.create({
      data: {
        provider: 'whatsapp',
        eventId: `idor-${k}`,
        signatureValid: true,
        payload: { entry: [] },
      },
    });
    const audit = await prisma.auditLog.create({
      data: {
        action: 'UPDATE',
        entity: 'Placement',
        entityId: placement.id,
        actorId: s.userId,
        branchId: branch.id,
        after: { clientRatePaise: 5_500_000, k },
      },
    });
    await prisma.scorecard.create({
      data: {
        subjectType: 'VENDOR',
        subjectId: vendor.id,
        periodType: 'MONTH',
        periodStart: new Date('2026-01-01'),
        score: 80,
        metrics: {},
      },
    });

    const aiRequest = await prisma.aiRequest.create({
      data: {
        feature: 'idor',
        provider: 'none',
        model: 'none',
        userId: s.userId,
        maskedPromptHash: randomBytes(32).toString('hex'),
      },
    });
    const out: Side = {
      aiRequestId: aiRequest.id,
      key,
      branchId: branch.id,
      employeeId: s.employeeId,
      userId: s.userId,
      email: s.email,
      clientId: client.id,
      clientContactId: contact.id,
      vendorId: vendor.id,
      vendorContactId: vendorContact.id,
      vendorUserId: vendorUser.id,
      vendorMobile,
      vehicleId: vehicle.id,
      ownFleetVehicleId: ownFleet.id,
      driverId: driver.id,
      enquiryId: enquiry.id,
      enquiryLineId: enquiryLine.id,
      enquiryNumber: enquiry.number,
      enquiryRecipientId: enquiryRecipient.id,
      placementId: placement.id,
      placementNumber: placement.number,
      allocationId: allocation.id,
      placementRecipientId: placementRecipient.id,
      placementTokenId: token.id,
      quoteId: quote.id,
      taskId: task.id,
      followUpId: followUp.id,
      emailAccountId: emailAccount.id,
      emailThreadId: thread.id,
      emailMessageId: emailMessage.id,
      emailAttachmentId: attachment.id,
      waConversationId: conv.id,
      waMessageId: waMessage.id,
      rateDraftId: rateDraft.id,
      blacklistId: blacklist.id,
      approvalId: approval.id,
      messageId: message.id,
      announcementId: announcement.id,
      documentId: document.id,
      notificationId: notification.id,
      deviceRowId: device.id,
      delegationId: delegation.id,
      reportScheduleId: schedule.id,
      importBatchId: importBatch.id,
      quoteImportId: quoteImport.id,
      rateImportId: rateImport.id,
      escalationTaskId: escTask.id,
      messageTemplateId: template.id,
      quickReplyId: quick.id,
      helpVideoId: video.id,
      legacySyncLogId: sync.id,
      webhookEventId: webhook.id,
      auditId: audit.id,
      scorecardVendorId: vendor.id,
      regionId: branch.regionId,
      zoneId: branch.zoneId,
    };
    for (const [m, id] of [
      ['client', client.id],
      ['clientContact', contact.id],
      ['vendor', vendor.id],
      ['vendorContact', vendorContact.id],
      ['vehicle', vehicle.id],
      ['vehicle', ownFleet.id],
      ['driver', driver.id],
      ['enquiry', enquiry.id],
      ['requirementRecipient', enquiryRecipient.id],
      ['placement', placement.id],
      ['requirementRecipient', placementRecipient.id],
      ['quote', quote.id],
      ['placementAllocation', allocation.id],
      ['placementToken', token.id],
      ['task', task.id],
      ['task', escTask.id],
      ['followUp', followUp.id],
      ['emailAccount', emailAccount.id],
      ['emailThread', thread.id],
      ['emailMessage', emailMessage.id],
      ['waConversation', conv.id],
      ['waMessage', waMessage.id],
      ['quoteDraft', rateDraft.id],
      ['blacklistEntry', blacklist.id],
      ['approvalRequest', approval.id],
      ['message', message.id],
      ['announcement', announcement.id],
      ['document', document.id],
      ['notification', notification.id],
      ['device', device.id],
      ['delegation', delegation.id],
      ['reportSchedule', schedule.id],
      ['importBatch', importBatch.id],
      ['importBatch', quoteImport.id],
      ['importBatch', rateImport.id],
      ['messageTemplate', template.id],
      ['quickReply', quick.id],
      ['helpVideo', video.id],
      ['legacySyncLog', sync.id],
      ['webhookEvent', webhook.id],
      ['aiRequest', aiRequest.id],
    ] as [string, string][])
      reg(m, id);
    return out;
  }

  const A = await side('A', branchA, sA);
  const B = await side('B', branchB, sB);

  // ---- sessions ----
  const sess = (email: string) => login(app, { identifier: email, password: TEST_PASSWORD });
  const vendorSession = async (mobile: string): Promise<Session> => {
    const device = `e2e-idor-${randomBytes(3).toString('hex')}`;
    await prisma.otpChallenge.deleteMany({ where: { mobile } });
    const req = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ mobile: mobile.slice(-10), purpose: 'LOGIN', deviceId: device })
      .expect(200);
    const ver = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        challengeId: req.body.challengeId,
        code: '000000',
        deviceId: device,
        platform: 'ANDROID',
        appFlavor: 'partner',
      })
      .expect(200);
    return { ...ver.body, deviceId: device };
  };

  return {
    sfx,
    A,
    B,
    routeId: route.id,
    vehicleTypeId: vehicleType.id,
    locationId: origin.id,
    reasonId: reason.id,
    zoneId: zoneWest.id,
    regionId: regionWest.id,
    probeA: await sess(sA.email),
    probeB: await sess(sB.email),
    noPerm: await sess(sNone.email),
    ops: await sess(sOps.email),
    mkt: await sess(sMkt.email),
    fin: await sess(sFin.email),
    bmB: await sess(sBmB.email),
    vendorA: await vendorSession(A.vendorMobile),
    vendorB: await vendorSession(B.vendorMobile),
    rows,
    createdRoleIds: [probeRole.id, nonePermRole.id],
    createdUserIds,
    createdBranchIds: [branchA.id, branchB.id],
    createdEmployeeIds,
    designationId: designation.id,
    phoneRowId: phone.id,
    originLocationId: origin.id,
    destLocationId: dest.id,
  };
}

/**
 * Removes what `buildFixtures` created, children first, so the cumulative e2e database does not fill up with
 * branches, vendors and employees that other specs would then page through. Append-only audit rows stay (no foreign
 * keys). Every step is best effort: a row that something else now references is left alone.
 */
export async function cleanupFixtures(app: INestApplication, fx: Fixtures): Promise<void> {
  const prisma = app.get(PrismaService);
  const sides = [fx.A, fx.B];
  const pick = (k: keyof Side) => sides.map((x) => x[k] as string);
  const users = fx.createdUserIds;
  const steps: [string, () => Promise<unknown>][] = [
    ['sessions', () => prisma.refreshToken.deleteMany({ where: { userId: { in: users } } })],
    ['devices', () => prisma.device.deleteMany({ where: { userId: { in: users } } })],
    [
      'otp',
      () =>
        prisma.otpChallenge.deleteMany({
          where: { mobile: { in: sides.map((x) => x.vendorMobile) } },
        }),
    ],
    ['notifications', () => prisma.notification.deleteMany({ where: { userId: { in: users } } })],
    ['ai', () => prisma.aiRequest.deleteMany({ where: { id: { in: pick('aiRequestId') } } })],
    [
      'scorecards',
      () => prisma.scorecard.deleteMany({ where: { subjectId: { in: pick('vendorId') } } }),
    ],
    [
      'tasks',
      async () => {
        const ids = [...pick('taskId'), ...pick('escalationTaskId')];
        await prisma.taskEscalation.deleteMany({ where: { taskId: { in: ids } } });
        await prisma.task.deleteMany({ where: { id: { in: ids } } });
      },
    ],
    [
      'followUps',
      () => prisma.followUp.deleteMany({ where: { ownerId: { in: fx.createdEmployeeIds } } }),
    ],
    [
      'quotes',
      async () => {
        const q = { quoteId: { in: pick('quoteId') } };
        await prisma.quoteRevision.deleteMany({ where: q });
        await prisma.placementToken.deleteMany({
          where: { placementId: { in: pick('placementId') } },
        });
        await prisma.placementAllocation.deleteMany({
          where: { placementId: { in: pick('placementId') } },
        });
        await prisma.quote.deleteMany({ where: { id: { in: pick('quoteId') } } });
      },
    ],
    [
      'recipients',
      () =>
        prisma.requirementRecipient.deleteMany({
          where: {
            OR: [
              { placementId: { in: pick('placementId') } },
              { enquiryId: { in: pick('enquiryId') } },
            ],
          },
        }),
    ],
    [
      'whatsapp',
      async () => {
        await prisma.quoteDraft.deleteMany({
          where: { conversationId: { in: pick('waConversationId') } },
        });
        await prisma.waMessage.deleteMany({
          where: { conversationId: { in: pick('waConversationId') } },
        });
        await prisma.waConversation.deleteMany({ where: { id: { in: pick('waConversationId') } } });
        await prisma.waPhoneNumber.deleteMany({ where: { id: fx.phoneRowId } });
      },
    ],
    ['messages', () => prisma.message.deleteMany({ where: { id: { in: pick('messageId') } } })],
    [
      'email',
      async () => {
        const threads = pick('emailThreadId');
        await prisma.emailAttachment.deleteMany({
          where: { message: { threadId: { in: threads } } },
        });
        await prisma.emailMessage.deleteMany({ where: { threadId: { in: threads } } });
        await prisma.emailThread.deleteMany({ where: { id: { in: threads } } });
        await prisma.emailAccountAccess.deleteMany({
          where: { accountId: { in: pick('emailAccountId') } },
        });
        await prisma.emailAccount.deleteMany({ where: { id: { in: pick('emailAccountId') } } });
      },
    ],
    [
      'requirements',
      async () => {
        await prisma.enquiryLine.deleteMany({ where: { enquiryId: { in: pick('enquiryId') } } });
        await prisma.placement.deleteMany({ where: { id: { in: pick('placementId') } } });
        await prisma.enquiry.deleteMany({ where: { id: { in: pick('enquiryId') } } });
      },
    ],
    [
      'approvals',
      () => prisma.approvalRequest.deleteMany({ where: { id: { in: pick('approvalId') } } }),
    ],
    [
      'blacklist',
      () => prisma.blacklistEntry.deleteMany({ where: { id: { in: pick('blacklistId') } } }),
    ],
    [
      'delegations',
      () => prisma.delegation.deleteMany({ where: { id: { in: pick('delegationId') } } }),
    ],
    [
      'schedules',
      () => prisma.reportSchedule.deleteMany({ where: { id: { in: pick('reportScheduleId') } } }),
    ],
    [
      'announcements',
      () => prisma.announcement.deleteMany({ where: { id: { in: pick('announcementId') } } }),
    ],
    ['documents', () => prisma.document.deleteMany({ where: { id: { in: pick('documentId') } } })],
    ['imports', () => prisma.importBatch.deleteMany({ where: { uploadedById: { in: users } } })],
    [
      'files',
      () => prisma.fileObject.deleteMany({ where: { storageKey: { startsWith: 'idor/' } } }),
    ],
    [
      'catalogues',
      async () => {
        await prisma.messageTemplate.deleteMany({
          where: { id: { in: pick('messageTemplateId') } },
        });
        await prisma.quickReply.deleteMany({ where: { id: { in: pick('quickReplyId') } } });
        await prisma.helpVideo.deleteMany({ where: { id: { in: pick('helpVideoId') } } });
        await prisma.legacySyncLog.deleteMany({ where: { id: { in: pick('legacySyncLogId') } } });
        await prisma.webhookEvent.deleteMany({ where: { id: { in: pick('webhookEventId') } } });
      },
    ],
    [
      'supply',
      async () => {
        await prisma.vendorRoute.deleteMany({ where: { vendorId: { in: pick('vendorId') } } });
        await prisma.driver.deleteMany({ where: { vendorId: { in: pick('vendorId') } } });
        await prisma.vehicle.deleteMany({
          where: { id: { in: [...pick('vehicleId'), ...pick('ownFleetVehicleId')] } },
        });
      },
    ],
    [
      'users',
      async () => {
        await prisma.userRole.deleteMany({ where: { userId: { in: users } } });
        await prisma.user.deleteMany({ where: { id: { in: users } } });
      },
    ],
    [
      'vendors',
      async () => {
        await prisma.vendorContact.deleteMany({ where: { vendorId: { in: pick('vendorId') } } });
        await prisma.vendor.deleteMany({ where: { id: { in: pick('vendorId') } } });
      },
    ],
    [
      'clients',
      async () => {
        await prisma.clientContact.deleteMany({ where: { clientId: { in: pick('clientId') } } });
        await prisma.client.deleteMany({ where: { id: { in: pick('clientId') } } });
      },
    ],
    [
      'employees',
      () => prisma.employee.deleteMany({ where: { id: { in: fx.createdEmployeeIds } } }),
    ],
    [
      'roles',
      async () => {
        await prisma.rolePermission.deleteMany({ where: { roleId: { in: fx.createdRoleIds } } });
        await prisma.roleFieldGroup.deleteMany({ where: { roleId: { in: fx.createdRoleIds } } });
        await prisma.role.deleteMany({ where: { id: { in: fx.createdRoleIds } } });
      },
    ],
    [
      'reference',
      async () => {
        await prisma.route.deleteMany({ where: { id: fx.routeId } });
        await prisma.location.deleteMany({
          where: { id: { in: [fx.originLocationId, fx.destLocationId] } },
        });
        await prisma.vehicleType.deleteMany({ where: { id: fx.vehicleTypeId } });
        await prisma.reasonCode.deleteMany({ where: { id: fx.reasonId } });
        await prisma.designation.deleteMany({ where: { id: fx.designationId } });
      },
    ],
    [
      'branches',
      async () => {
        await prisma.branchWorkingHour.deleteMany({
          where: { branchId: { in: fx.createdBranchIds } },
        });
        await prisma.branchCoverage.deleteMany({
          where: { branchId: { in: fx.createdBranchIds } },
        });
        await prisma.branch.deleteMany({ where: { id: { in: fx.createdBranchIds } } });
      },
    ],
  ];
  for (const [name, run] of steps) {
    try {
      await retry(async () => run());
    } catch (e) {
      console.warn(
        `idor cleanup: ${name} left behind (${String(e).split('\n')[0]?.slice(0, 120)})`,
      );
    }
  }
}
