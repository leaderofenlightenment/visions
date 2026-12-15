# Legacy Eden checkout and fulfillment

Historical reference only. Use [OS rollout](os-launch.md) for current offers and payment setup.

The public VISIONS landing page is `/start`. It leads with the free framework. Existing buyers open `/#course` and sign in with their enrolled VISIONS account.

The existing $33 and $333 checkout links on `/start` are paused because the previous offers sold experiences in the retired workspaces. Keep their destination settings for when the products are updated. **Work with Eric** continues to use its own application link when configured.

| Environment setting | Purpose |
| --- | --- |
| `VISIONS_EDEN_COURSE_CHECKOUT_URL` | Existing Master Creator checkout configuration |
| `VISIONS_EDEN_AI_CHECKOUT_URL` | Existing VISIONS AI checkout configuration |
| `VISIONS_EDEN_COACHING_APPLICATION_URL` | Active Work with Eric application destination when configured |

Eden processes purchases independently. After verifying a sale, grant the corresponding VISIONS enrollment using the learner's account. Course delivery checks that enrollment, including for access from an existing buyer link. See [course enrollment](course-import.md#enroll-learners) and [Eden checkout links](https://eden.so/help/store/use-your-own-landing-page/).

The previously configured Eden buyer and draft server endpoints retain their existing authentication and authorization. The simplified free framework has no guide interface and never forwards the learner's workbook answers. Manage any separate Eden product access in Eden. [Eden buyer API](https://eden.so/developers/buyers/)
